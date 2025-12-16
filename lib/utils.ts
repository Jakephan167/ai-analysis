import { WeightConfig, Currency } from '@/types'

export function normalizeWeights(partial: Pick<WeightConfig, 'wCpa' | 'wCtr' | 'wCvr' | 'wConversions'>): WeightConfig {
  const total = partial.wCpa + partial.wCtr + partial.wCvr + (partial.wConversions || 0)
  const safe = total > 0 ? total : 1
  return {
    wCpa: partial.wCpa / safe,
    wCtr: partial.wCtr / safe,
    wCvr: partial.wCvr / safe,
    wConversions: (partial.wConversions || 0) / safe,
    volumeTempering: false,
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return `${(value * 100).toFixed(2)}%`
}

export function formatCurrency(value: number, currency: Currency): string {
  if (!Number.isFinite(value)) return '—'
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return new Intl.NumberFormat().format(value)
}

export function safeNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const n = Number(v.replace(/[,\s]/g, ''))
    return Number.isFinite(n) ? n : null
  }
  return null
}

/**
 * Normalize strings for matching by:
 * - Converting to lowercase
 * - Removing file extensions
 * - Removing special characters and spaces
 * - Trimming whitespace
 */
function normalizeForMatching(str: string): string {
  return str
    .toLowerCase()
    .replace(/\.[^/.]+$/, '') // Remove file extension
    .replace(/[^a-z0-9]/g, '') // Remove special characters
    .trim()
}

/**
 * Calculate similarity score between two strings using Levenshtein-like approach
 * Returns a score from 0 to 1, where 1 is a perfect match
 */
function calculateSimilarity(str1: string, str2: string): number {
  const s1 = normalizeForMatching(str1)
  const s2 = normalizeForMatching(str2)
  
  if (s1 === s2) return 1.0
  if (s1.length === 0 || s2.length === 0) return 0.0
  
  // Check if one string contains the other
  if (s1.includes(s2) || s2.includes(s1)) return 0.8
  
  // Calculate longest common subsequence
  const len1 = s1.length
  const len2 = s2.length
  const matrix: number[][] = Array(len1 + 1)
    .fill(null)
    .map(() => Array(len2 + 1).fill(0))
  
  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        matrix[i]![j] = matrix[i - 1]![j - 1]! + 1
      } else {
        matrix[i]![j] = Math.max(matrix[i - 1]![j]!, matrix[i]![j - 1]!)
      }
    }
  }
  
  const lcs = matrix[len1]![len2]!
  const similarity = (2 * lcs) / (len1 + len2)
  return similarity
}

/**
 * Match creative names with video file names
 * Returns an array of matches with similarity scores
 */
export interface MatchResult {
  creativeId: string
  videoId: string
  videoFileName: string
  similarity: number
}

export function matchCreativesWithVideos(
  creativeIds: string[],
  videos: Array<{ id: string; fileName: string }>
): MatchResult[] {
  const matches: MatchResult[] = []
  const threshold = 0.3 // Minimum similarity threshold (30%)
  
  for (const creativeId of creativeIds) {
    for (const video of videos) {
      const similarity = calculateSimilarity(creativeId, video.fileName)
      
      if (similarity >= threshold) {
        matches.push({
          creativeId,
          videoId: video.id,
          videoFileName: video.fileName,
          similarity,
        })
      }
    }
  }
  
  // Sort by similarity (highest first)
  matches.sort((a, b) => b.similarity - a.similarity)
  
  // Remove duplicates - keep only the best match for each creative/video pair
  const uniqueMatches: MatchResult[] = []
  const seenCreatives = new Set<string>()
  const seenVideos = new Set<string>()
  
  for (const match of matches) {
    if (!seenCreatives.has(match.creativeId) && !seenVideos.has(match.videoId)) {
      uniqueMatches.push(match)
      seenCreatives.add(match.creativeId)
      seenVideos.add(match.videoId)
    }
  }
  
  return uniqueMatches
}


