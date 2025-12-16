import { MappedRow, ScoredRow, WeightConfig, Confidence } from '@/types'
import { clamp } from './utils'

export type RankConfig = {
  conversion_metric: string
  value_metric?: string
  use_skan?: boolean
  weights: Partial<Record<'CPA'|'CTR'|'CVR'|'ROAS', number>>
  include_roas_in_score?: boolean
  volume_tempering_enabled?: boolean
}

export type RankedRow = MappedRow & {
  CTR: number
  CVR: number
  CPA: number
  ROAS?: number
  norm_CTR: number
  norm_CVR: number
  norm_CPA: number
  norm_ROAS?: number
  score: number
  volume_factor: number
  final_score: number
  confidence: Confidence
  Rank: number
}

export function computeDerived(row: MappedRow, totalSpend?: number) {
  const ctr = row.impressions > 0 ? row.clicks / row.impressions : 0
  const cvr = row.clicks > 0 ? row.conversions / row.clicks : 0
  // CPA = cost / conversions (return 0 if conversions = 0 for reporting)
  const cpa = row.conversions > 0 ? row.spend / row.conversions : 0
  // Hook Rate = (2-second video views / impressions) x 100
  const hookRate = row.impressions > 0 && row.videoViews2s !== undefined 
    ? (row.videoViews2s / row.impressions) * 100 
    : 0
  // Use provided CPC/CPM if available, otherwise calculate
  const cpc = row._rawCpc !== undefined ? row._rawCpc : (row.clicks > 0 ? row.spend / row.clicks : 0)
  const cpm = row._rawCpm !== undefined ? row._rawCpm : (row.impressions > 0 ? (row.spend / row.impressions) * 1000 : 0)
  const conversions = row.conversions
  const volumeAdjustment = Math.log10(Math.max(row.impressions, 1) + 1)
  const spend = row.spend
  const spendPercentage = totalSpend && totalSpend > 0 ? (row.spend / totalSpend) * 100 : 0
  return { ctr, cvr, cpa, hookRate, cpc, cpm, conversions, volumeAdjustment, spend, spendPercentage }
}

export type MinMax = { min: number; max: number; constant: boolean }

export function minMax(values: number[]): MinMax {
  const finite = values.filter((v) => Number.isFinite(v))
  if (finite.length === 0) return { min: 0, max: 1, constant: true }
  const min = Math.min(...finite)
  const max = Math.max(...finite)
  return { min, max, constant: min === max }
}

export function minMaxNormalize(value: number, mm: MinMax): number {
  if (mm.constant) return 0.5
  return (value - mm.min) / Math.max(mm.max - mm.min, 1e-9)
}

export function confidenceFor(row: MappedRow): { confidence: Confidence; reasons: string[] } {
  const reasons: string[] = []
  let confidence: Confidence = 'High'
  if (row.impressions < 1000 || row.conversions < 5) {
    confidence = 'Low'
    if (row.impressions < 1000) reasons.push('Low impressions (<1,000)')
    if (row.conversions < 5) reasons.push('Low conversions (<5)')
  } else if (row.impressions < 10000 || row.conversions < 20) {
    confidence = 'Med'
    if (row.impressions < 10000) reasons.push('Moderate impressions (<10,000)')
    if (row.conversions < 20) reasons.push('Moderate conversions (<20)')
  }
  return { confidence, reasons }
}

export function rankAssets(rows: MappedRow[], config: RankConfig): RankedRow[] {
  const {
    conversion_metric = 'Purchases',
    value_metric = 'Purchase(USD)',
    use_skan = false,
    weights = { CPA: 0.50, CTR: 0.30, CVR: 0.20 },
    include_roas_in_score = false,
    volume_tempering_enabled = true
  } = config

  // Compute derived metrics for each row
  const enriched = rows.map(row => {
    const ctr = row.impressions > 0 ? row.clicks / row.impressions : 0
    const cvr = row.clicks > 0 ? row.conversions / row.clicks : 0
    const cpa = row.conversions > 0 ? row.spend / Math.max(row.conversions, 1) : row.spend / 1
    const volume_adjustment = Math.log10(Math.max(row.impressions, 1) + 1)
    
    // ROAS if revenue available
    const roas = value_metric && (row as any)[value_metric] ? ((row as any)[value_metric] as number) / Math.max(row.spend, 1) : 0
    
    return {
      ...row,
      CTR: ctr,
      CVR: cvr,
      CPA: cpa,
      ROAS: roas,
      volume_adjustment
    }
  })

  // Determine available metrics and normalize weights
  const availableMetrics: string[] = ['CTR', 'CVR', 'CPA']
  if (include_roas_in_score && value_metric) {
    availableMetrics.push('ROAS')
  }

  const totalWeight = availableMetrics.reduce((sum, metric) => {
    return sum + (weights[metric as keyof typeof weights] || 0)
  }, 0)

  const normalizedWeights = availableMetrics.reduce((acc, metric) => {
    const weight = weights[metric as keyof typeof weights] || 0
    acc[metric] = totalWeight > 0 ? weight / totalWeight : 1 / availableMetrics.length
    return acc
  }, {} as Record<string, number>)

  // Normalize each metric
  const ctrMM = minMax(enriched.map(r => r.CTR))
  const cvrMM = minMax(enriched.map(r => r.CVR))
  const cpaMM = minMax(enriched.map(r => r.CPA))
  const roasMM = include_roas_in_score && value_metric ? minMax(enriched.map(r => r.ROAS || 0)) : null

  const scored = enriched.map(row => {
    const norm_CTR = minMaxNormalize(row.CTR, ctrMM)
    const norm_CVR = minMaxNormalize(row.CVR, cvrMM)
    const norm_CPA = 1 - minMaxNormalize(row.CPA, cpaMM) // Invert CPA (lower is better)
    const norm_ROAS = roasMM ? minMaxNormalize(row.ROAS || 0, roasMM) : 0

    // Calculate base score
    let score = (normalizedWeights.CTR || 0) * norm_CTR + 
                (normalizedWeights.CVR || 0) * norm_CVR + 
                (normalizedWeights.CPA || 0) * norm_CPA
    
    if (include_roas_in_score && roasMM) {
      score += (normalizedWeights.ROAS || 0) * norm_ROAS
    }

    // Volume tempering
    const volume_factor = volume_tempering_enabled ? 
      clamp(row.volume_adjustment / 3, 0.6, 1.0) : 1.0
    
    const final_score = score * volume_factor

    // Confidence
    const { confidence } = confidenceFor(row)

    return {
      ...row,
      norm_CTR,
      norm_CVR,
      norm_CPA,
      norm_ROAS: roasMM ? norm_ROAS : undefined,
      score,
      volume_factor,
      final_score,
      confidence,
      Rank: 0 // Will be set after sorting
    }
  })

  // Sort by final_score DESC, then apply tie-breakers
  scored.sort((a, b) => {
    if (b.final_score !== a.final_score) return b.final_score - a.final_score
    
    // Tie-breakers: higher conversions, lower CPA, higher impressions
    if (b.conversions !== a.conversions) return b.conversions - a.conversions
    if (a.CPA !== b.CPA) return a.CPA - b.CPA
    return b.impressions - a.impressions
  })

  // Assign ranks
  scored.forEach((row, index) => {
    row.Rank = index + 1
  })

  return scored
}

// Helper function to detect total/summary rows
function isTotalRow(row: MappedRow): boolean {
  const creativeId = row.creative_id.toLowerCase().trim()
  const totalKeywords = ['total', 'all', 'summary', 'grand total', 'overall']
  return totalKeywords.some(keyword => creativeId.includes(keyword))
}

// Creative Effectiveness Score (CES) calculation
export function scoreRows(rows: MappedRow[], weights: WeightConfig): {
  scored: ScoredRow[]
  warnings: string[]
} {
  // Filter out total rows from calculations
  const dataRows = rows.filter(row => !isTotalRow(row))
  
  // Calculate total spend for spend percentage calculation (using data rows only)
  const totalSpend = dataRows.reduce((sum, row) => sum + row.spend, 0)
  
  // Compute all derived metrics (using data rows only)
  const derived = dataRows.map(r => computeDerived(r, totalSpend))
  
  const warnings: string[] = []
  
  // Calculate max values for normalization (Step 1)
  const cvrValues = derived.map(d => d.cvr).filter(v => Number.isFinite(v) && v >= 0)
  const cpaValues = derived.map(d => d.cpa).filter(v => Number.isFinite(v) && v >= 0)
  const conversionsValues = derived.map(d => d.conversions).filter(v => Number.isFinite(v) && v >= 0)
  
  const maxCvr = cvrValues.length > 0 ? Math.max(...cvrValues) : 1
  const maxCpa = cpaValues.length > 0 ? Math.max(...cpaValues) : 1
  const maxConversions = conversionsValues.length > 0 ? Math.max(...conversionsValues) : 1
  
  if (maxCvr === 0) warnings.push('CVR has no variance; all values are 0')
  if (maxCpa === 0) warnings.push('CPA has no variance; all values are 0')
  if (maxConversions === 0) warnings.push('Conversions has no variance; all values are 0')
  if (dataRows.every(r => r.conversions === 0)) {
    warnings.push('Conversions are 0 for all rows; CPA is not meaningful')
  }

  // Score all rows but use filtered dataRows for calculations
  const totalRows = rows.filter(row => isTotalRow(row))
  const scoredDataRows: ScoredRow[] = dataRows.map((row, idx) => {
    const d = derived[idx]!
    
    // Step 1: Normalize each metric
    // CVR_norm = CVR / max(CVR) (higher is better)
    const cvrNorm = maxCvr > 0 ? d.cvr / maxCvr : 0
    
    // CPA_norm = 1 - CPA / max(CPA) (lower is better, so we invert it)
    // If maxCpa is 0, all CPAs are 0 (no conversions), so all get CPA_norm = 1 (equally good)
    const cpaNorm = maxCpa > 0 ? 1 - (d.cpa / maxCpa) : 1
    
    // Conversions_norm = Conversions / max(Conversions) (higher is better)
    const conversionsNorm = maxConversions > 0 ? d.conversions / maxConversions : 0
    
    // Step 2: Compute the Weighted Performance Score
    // Performance Score = (0.50 × Conversions_norm) + (0.30 × CPA_norm) + (0.20 × CVR_norm)
    const performanceScore = (0.50 * conversionsNorm) + (0.30 * cpaNorm) + (0.20 * cvrNorm)
    
    // For backwards compatibility, keep normalized values for display
    // But we use simple max normalization for the new formula
    const ctrMM = minMax(derived.map(d => d.ctr))
    const normCtr = minMaxNormalize(d.ctr, ctrMM)
    const normCvr = cvrNorm // Use the new normalization
    const normCpa = cpaNorm // Use the new normalization  
    const normConversions = conversionsNorm // Use the new normalization
    
    // The final score is the performance score (already between 0 and 1)
    const finalScore = performanceScore
    
    const { confidence, reasons } = confidenceFor(row)
    
    return {
      ...row,
      ctr: d.ctr,
      cvr: d.cvr,
      cpa: d.cpa,
      hookRate: d.hookRate,
      cpc: d.cpc,
      cpm: d.cpm,
      conversions: d.conversions,
      volumeAdjustment: d.volumeAdjustment,
      normCtr,
      normCvr,
      normCpa,
      normCpc: 0, // Not used in CES formula
      normCpm: 0, // Not used in CES formula
      normConversions,
      score: finalScore,
      confidence,
      lowConfidenceReasons: reasons,
      spend: d.spend,
      spendPercentage: d.spendPercentage
    }
  })

  // Sort by score descending
  scoredDataRows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (b.conversions !== a.conversions) return b.conversions - a.conversions
    if (a.cpa !== b.cpa) return a.cpa - b.cpa
    return b.impressions - a.impressions
  })

  // Add total rows at the end without scoring
  const totalRowsScored: ScoredRow[] = totalRows.map((row, idx) => {
    const d = computeDerived(row, totalSpend)
    return {
      ...row,
      ctr: d.ctr,
      cvr: d.cvr,
      cpa: d.cpa,
      hookRate: d.hookRate,
      cpc: d.cpc,
      cpm: d.cpm,
      conversions: d.conversions,
      volumeAdjustment: d.volumeAdjustment,
      normCtr: 0,
      normCvr: 0,
      normCpa: 0,
      normCpc: 0,
      normCpm: 0,
      normConversions: 0,
      score: 0,
      confidence: 'Low',
      lowConfidenceReasons: ['Total row excluded from scoring'],
      spend: d.spend,
      spendPercentage: d.spendPercentage
    }
  })

  // Combine data rows (sorted by score) and total rows
  const scored = [...scoredDataRows, ...totalRowsScored]

  return { scored, warnings }
}


