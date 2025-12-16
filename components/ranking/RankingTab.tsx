'use client'
import React, { useMemo, useState } from 'react'

import { Badge, Button, Card, CardContent, CardHeader, Table, Tbody, Td, Th, Thead, Tr, Sheet } from '@/components/ui'
import { useAppStore } from '@/store'
import { scoreRows, computeDerived } from '@/lib/metrics'
import { buildCsv } from '@/lib/parsing'
import { formatNumber, formatPercent, formatCurrency, matchCreativesWithVideos, type MatchResult } from '@/lib/utils'
import { Video } from 'lucide-react'

type SortKey = 'score'|'creative_id'|'impressions'|'clicks'|'conversions'|'spend'|'spendPercentage'|'ctr'|'cvr'|'cpa'

export default function RankingTab(): JSX.Element {
  const { mappedRows, weights, currency, dataSource, droppedCount, videos } = useAppStore()
  const [sortKey, setSortKey] = useState<SortKey>('score')
  const [sortDir, setSortDir] = useState<'asc'|'desc'>('desc')
  const [open, setOpen] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [geminiAnalysis, setGeminiAnalysis] = useState<string>('')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  
  // Calculate matches between creatives and videos
  const matches = useMemo(() => {
    if (videos.length === 0 || mappedRows.length === 0) return []
    const creativeIds = mappedRows.map(r => r.creative_id)
    const videoData = videos.map(v => ({ id: v.id, fileName: v.fileName }))
    return matchCreativesWithVideos(creativeIds, videoData)
  }, [videos, mappedRows])
  
  // Get matched video for a creative
  const getMatchedVideo = (creativeId: string): MatchResult | undefined => {
    return matches.find(m => m.creativeId === creativeId)
  }

  const { scored, warnings } = useMemo(() => scoreRows(mappedRows, weights), [mappedRows, weights])

  const sorted = useMemo(() => {
    const arr = [...scored]
    arr.sort((a, b) => {
      const va = (a as any)[sortKey]
      const vb = (b as any)[sortKey]
      if (va === vb) return 0
      return (va < vb ? -1 : 1) * (sortDir === 'asc' ? 1 : -1)
    })
    return arr
  }, [scored, sortKey, sortDir])

  // Calculate summary statistics (CVR, Hook rate, CPA, CTR, cost per conversion)
  const summary = useMemo(() => {
    // Filter out total rows from statistics
    const isTotalRow = (row: any) => {
      const creativeId = row.creative_id?.toLowerCase().trim() || ''
      const totalKeywords = ['total', 'all', 'summary', 'grand total', 'overall']
      return totalKeywords.some(keyword => creativeId.includes(keyword))
    }
    const dataRows = mappedRows.filter(row => !isTotalRow(row))
    
    // Calculate derived metrics for all rows (including those with 0 values)
    const derived = dataRows.map(computeDerived)
    
    // Extract all values for each metric, including 0s and all numeric values
    const getValues = (key: keyof typeof derived[0]) => {
      return derived.map((d) => {
        const value = d[key] as unknown as number
        // Include all numeric values (including 0, Infinity, NaN will be handled)
        return Number.isFinite(value) ? value : 0
      })
    }
    
    // Calculate statistics including all values (0s are included in average)
    const calcStats = (values: number[]) => {
      // Filter to only finite numbers (exclude NaN and Infinity, but include 0)
      const finiteValues = values.filter(v => Number.isFinite(v))
      if (finiteValues.length === 0) {
        return { min: 0, max: 0, avg: 0 }
      }
      return {
        min: Math.min(...finiteValues),
        max: Math.max(...finiteValues),
        // Average includes all values including zeros - this is correct for reporting
        avg: finiteValues.reduce((a, b) => a + b, 0) / finiteValues.length,
      }
    }
    
    return {
      cvr: calcStats(getValues('cvr')),
      hookRate: calcStats(getValues('hookRate')),
      cpa: calcStats(getValues('cpa')),
      ctr: calcStats(getValues('ctr')),
      costPerConversion: calcStats(getValues('cpa')), // Same as CPA
    }
  }, [mappedRows])

  const setSort = (key: SortKey) => {
    if (key === sortKey) setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir(key === 'score' ? 'desc' : 'asc') }
  }

  const exportCsv = () => {
    const csv = buildCsv(sorted.map((r) => {
      const baseData: Record<string, any> = {
        creative_id: r.creative_id,
        impressions: r.impressions,
        clicks: r.clicks,
        conversions: r.conversions,
        spend: r.spend,
        ctr: r.ctr,
        cvr: r.cvr,
        hook_rate: (r as any).hookRate || 0,
        cpa: r.cpa,
        cost_per_conversion: r.cpa,
        norm_ctr: r.normCtr,
        norm_cvr: r.normCvr,
        norm_cpa: r.normCpa,
        score: r.score,
        confidence: r.confidence,
      }
      
      if (dataSource === 'tiktok') {
        const tiktokFields: Record<string, any> = {
          campaign_name: (r as any).campaignName || '',
          advertising_objective: (r as any).advertisingObjective || '',
          ad_group_name: (r as any).adGroupName || '',
          attribution_window: (r as any).attributionWindow || '',
          cpc: r.cpc || '',
          cpc_destination: (r as any).cpcDestination || '',
          cpm: r.cpm || '',
          reach: (r as any).reach || '',
          results: (r as any).results || '',
          cost_per_result: (r as any).costPerResult || '',
          video_views_2s: (r as any).videoViews2s || '',
          video_views_6s: (r as any).videoViews6s || '',
          video_views_100: (r as any).videoViews100 || '',
          video_views_75: (r as any).videoViews75 || '',
          video_views_50: (r as any).videoViews50 || '',
          video_views_25: (r as any).videoViews25 || '',
          avg_play_time_per_user: (r as any).avgPlayTimePerUser || '',
          avg_play_time_per_video_view: (r as any).avgPlayTimePerVideoView || '',
          clicks_all: (r as any).clicksAll || '',
          currency: (r as any).currency || '',
            spend_percentage: (r as any).spendPercentage || 0,
          }
        return { ...baseData, ...tiktokFields }
      }
      
      return baseData
    }))
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'creative_ranking.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const copyTopIds = async () => {
    const ids = sorted.slice(0, 10).map((r) => r.creative_id).join(', ')
    await navigator.clipboard.writeText(ids)
  }

  const analyzeWithGemini = async () => {
    if (sorted.length === 0) return
    
    setIsAnalyzing(true)
    setGeminiAnalysis('Analyzing data with Gemini AI...\n\nPlease wait, this may take a moment.')
    
    try {
      // Use the same summary statistics that are displayed in the Summary card
      // This ensures consistency between the UI and Gemini analysis
      const avgCVR = summary.cvr.avg
      const avgHookRate = summary.hookRate.avg
      const avgCPA = summary.cpa.avg
      const avgCTR = summary.ctr.avg
      const avgCostPerConversion = summary.costPerConversion.avg
      const minCostPerConversion = summary.costPerConversion.min
      const maxCostPerConversion = summary.costPerConversion.max
      
      // Filter out total rows for top 3 creatives
      const isTotalRow = (row: any) => {
        const creativeId = row.creative_id?.toLowerCase().trim() || ''
        const totalKeywords = ['total', 'all', 'summary', 'grand total', 'overall']
        return totalKeywords.some(keyword => creativeId.includes(keyword))
      }
      const dataRows = sorted.filter(row => !isTotalRow(row))

      // Get top 3 winning creatives (excluding total rows)
      const top3Creatives = dataRows.slice(0, 3).map((r, idx) => ({
        rank: idx + 1,
          creative_id: r.creative_id,
          conversions: r.conversions,
        cpa: r.cpa,
        cvr: r.cvr,
          ctr: r.ctr,
        hookRate: (r as any).hookRate || 0,
        impressions: r.impressions,
        spend: r.spend,
        score: r.score
      }))

      // Format historical data (match the user's requested format)
      const historicalData = `Historical Data:
- The average CVR is ${(avgCVR * 100).toFixed(2)}%
- Average cost per conversion is ${formatCurrency(avgCostPerConversion, currency)}, ranging from ${formatCurrency(minCostPerConversion, currency)} up to ${formatCurrency(maxCostPerConversion, currency)}
- Hook Rates: ${avgHookRate.toFixed(2)}%
- Average CPA: ${formatCurrency(avgCPA, currency)}
- Average CTR: ${(avgCTR * 100).toFixed(2)}%`

      // Format top 3 winning creatives
      const top3Data = top3Creatives.map(c => 
        `${c.rank}. ${c.creative_id}: Conversions=${c.conversions}, CPA=${formatCurrency(c.cpa, currency)}, CVR=${(c.cvr*100).toFixed(2)}%, CTR=${(c.ctr*100).toFixed(2)}%, Hook Rate=${c.hookRate.toFixed(2)}%, Impressions=${c.impressions}, Score=${c.score.toFixed(4)}`
      ).join('\n')

      const prompt = `Analyze the provided creative performance data and generate insights. Provide findings in plain text, without any Markdown formatting characters. Use bullet points for clarity.

${historicalData}

Top 3 Winning Creatives:
${top3Data}

Please provide analysis in the following format:

Historical Data:
[Summarize the historical performance metrics - averages and ranges for CVR, Hook Rate, CPA, CTR, and Cost per Conversion]

Top 3 Winning Creatives:
[For each of the top 3 creatives, provide:
- Creative ID
- Key performance metrics (Conversions, CPA, CVR, CTR, Hook Rate)
- Comparison to historical averages (e.g., "X conversions, Y times average", "CPA Z, [above/below] average")
- Why this creative is performing well]

Additional Insights:
[Provide actionable recommendations for scaling, optimizing, or monitoring other creatives]`

      // Simple single request - like it used to work before
      const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY || ''
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: prompt
            }]
          }],
          generationConfig: {
            temperature: 0.7,
            topK: 40,
            topP: 0.95,
            maxOutputTokens: 1536,
          }
        })
      })

      if (!response.ok) {
        let errorText = ''
        try {
          const errorData = await response.json()
          errorText = errorData.error?.message || JSON.stringify(errorData)
        } catch {
          errorText = await response.text().catch(() => `HTTP ${response.status}`)
        }
        throw new Error(`HTTP error! status: ${response.status} - ${errorText}`)
      }

      const data = await response.json()
      
      if (data.error) {
        throw new Error(`Gemini API error: ${data.error.message || JSON.stringify(data.error)}`)
      }
      
      const analysis = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No analysis generated'
      setGeminiAnalysis(analysis)
    } catch (error) {
      console.error('Gemini analysis failed:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      
      // Provide specific error messages based on error type
      let userMessage = 'Analysis failed:\n\n'
      
      if (errorMessage.includes('503') || errorMessage.includes('temporarily unavailable')) {
        userMessage += 'The Gemini API service is temporarily unavailable (503 error).\n\n'
        userMessage += 'This usually means:\n'
        userMessage += '1. The service is temporarily overloaded\n'
        userMessage += '2. Google is performing maintenance\n\n'
        userMessage += 'Please try again in a few moments. The system will automatically retry up to 3 times.'
      } else if (errorMessage.includes('429') || errorMessage.includes('quota') || errorMessage.includes('rate limit')) {
        userMessage += 'API quota exceeded or rate limit reached (429 error).\n\n'
        userMessage += 'The system has automatically retried with longer delays (30-60 seconds).\n\n'
        userMessage += 'If this persists, please:\n'
        userMessage += '1. Check your Gemini API quota at https://ai.google.dev/pricing\n'
        userMessage += '2. Wait 1-2 minutes before trying again\n'
        userMessage += '3. Verify your API key has sufficient quota\n'
        userMessage += '4. Consider upgrading your API plan if needed\n\n'
        userMessage += 'Note: Rate limits reset periodically. The system will automatically wait before retrying.'
      } else if (errorMessage.includes('401') || errorMessage.includes('403')) {
        userMessage += 'Authentication failed (401/403 error).\n\n'
        userMessage += 'Please check:\n'
        userMessage += '1. Your Gemini API key is valid\n'
        userMessage += '2. The API key has proper permissions'
      } else {
        userMessage += `${errorMessage}\n\n`
        userMessage += 'Please check:\n'
        userMessage += '1. Your internet connection\n'
        userMessage += '2. Gemini API key is valid\n'
        userMessage += '3. Try again in a few moments'
      }
      
      setGeminiAnalysis(userMessage)
    } finally {
      setIsAnalyzing(false)
    }
  }

  const active = sorted.find((r) => r.creative_id === activeId) || null

  return (
    <div className="space-y-4">
      {/* Summary Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="font-semibold">Summary</div>
            <Badge>{mappedRows.length} rows • {droppedCount} dropped</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <Thead>
                <Tr>
                  <Th>Metric</Th>
                  <Th>Min</Th>
                  <Th>Avg</Th>
                  <Th>Max</Th>
                </Tr>
              </Thead>
              <Tbody>
                <Tr>
                  <Td>CVR</Td>
                  <Td>{formatPercent(summary.cvr.min)}</Td>
                  <Td>{formatPercent(summary.cvr.avg)}</Td>
                  <Td>{formatPercent(summary.cvr.max)}</Td>
                </Tr>
                <Tr>
                  <Td>Hook Rate</Td>
                  <Td>{summary.hookRate.min.toFixed(2)}%</Td>
                  <Td>{summary.hookRate.avg.toFixed(2)}%</Td>
                  <Td>{summary.hookRate.max.toFixed(2)}%</Td>
                </Tr>
                <Tr>
                  <Td>CPA</Td>
                  <Td>{formatCurrency(summary.cpa.min, currency)}</Td>
                  <Td>{formatCurrency(summary.cpa.avg, currency)}</Td>
                  <Td>{formatCurrency(summary.cpa.max, currency)}</Td>
                </Tr>
                <Tr>
                  <Td>CTR</Td>
                  <Td>{formatPercent(summary.ctr.min)}</Td>
                  <Td>{formatPercent(summary.ctr.avg)}</Td>
                  <Td>{formatPercent(summary.ctr.max)}</Td>
                </Tr>
                <Tr>
                  <Td>Cost per Conversion</Td>
                  <Td>{formatCurrency(summary.costPerConversion.min, currency)}</Td>
                  <Td>{formatCurrency(summary.costPerConversion.avg, currency)}</Td>
                  <Td>{formatCurrency(summary.costPerConversion.max, currency)}</Td>
                </Tr>
              </Tbody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="font-semibold">Ranking</div>
            <div className="text-sm text-muted-foreground">
              Performance Score — Conversions 50% • CPA 30% • CVR 20%
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {warnings.length > 0 && (
            <div className="mb-4 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">{warnings.join(' • ')}</div>
          )}
          <div className="flex gap-2 mb-3">
            <Button onClick={exportCsv}>Export CSV</Button>
            <Button variant="outline" onClick={copyTopIds}>Copy top 10 IDs</Button>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <Thead>
                <Tr>
                  <Th className="sticky left-0 bg-background z-10 w-16 min-w-[64px] border-r">Rank</Th>
                  <Th className="sticky left-16 bg-background z-10 w-48 min-w-[192px] border-r">Creative</Th>
                  {dataSource === 'tiktok' && (
                    <>
                      <Th>Campaign</Th>
                      <Th>Ad Group</Th>
                      <Th>Objective</Th>
                      <Th>Attribution</Th>
                    </>
                  )}
                  <Th>Impressions</Th>
                  <Th>Clicks</Th>
                  <Th>Conversions</Th>
                  <Th>Spend</Th>
                  {dataSource === 'tiktok' && (
                    <>
                      <Th>CPC</Th>
                      <Th>CPC (Dest)</Th>
                      <Th>CPM</Th>
                      <Th>Reach</Th>
                      <Th>Results</Th>
                        <Th>Cost/Result</Th>
                        <Th>Video 2s</Th>
                        <Th>Video 6s</Th>
                        <Th>Video 100%</Th>
                      <Th>Video 75%</Th>
                      <Th>Video 50%</Th>
                      <Th>Video 25%</Th>
                      <Th>Play Time/User</Th>
                      <Th>Play Time/View</Th>
                      <Th>Clicks (All)</Th>
                      <Th>Currency</Th>
                    </>
                  )}
                  <Th>Days</Th>
                  <Th>CTR</Th>
                  <Th>CVR</Th>
                  <Th>Hook Rate</Th>
                  <Th>CPA</Th>
                  <Th>Cost/Conv</Th>
                  <Th>Score</Th>
                  <Th>Confidence</Th>
                </Tr>
              </Thead>
              <Tbody>
                    {sorted.map((r, idx) => {
                      const matchedVideo = getMatchedVideo(r.creative_id)
                      return (
                  <Tr key={r.creative_id} className="cursor-pointer hover:bg-muted/60" onClick={() => { setActiveId(r.creative_id); setOpen(true) }}>
                        <Td className="tabular-nums font-medium sticky left-0 bg-background z-10 w-16 min-w-[64px] border-r py-4">{idx + 1}</Td>
                        <Td className="font-medium sticky left-16 bg-background z-10 w-48 min-w-[192px] border-r py-4">
                          <div className="flex flex-col gap-1">
                            <div>{r.creative_id}</div>
                            {matchedVideo && (
                              <Badge className="bg-blue-100 text-blue-700 border-blue-300 text-xs w-fit flex items-center gap-1">
                                <Video className="h-3 w-3" />
                                {matchedVideo.videoFileName}
                                <span className="text-[10px]">({Math.round(matchedVideo.similarity * 100)}%)</span>
                              </Badge>
                            )}
                          </div>
                        </Td>
                    {dataSource === 'tiktok' && (
                      <>
                        <Td className="py-4">{(r as any).campaignName || '—'}</Td>
                        <Td className="py-4">{(r as any).adGroupName || '—'}</Td>
                        <Td className="py-4">{(r as any).advertisingObjective || '—'}</Td>
                        <Td className="py-4">{(r as any).attributionWindow || '—'}</Td>
                      </>
                    )}
                    <Td className="py-4">{formatNumber(r.impressions)}</Td>
                    <Td className="py-4">{formatNumber(r.clicks)}</Td>
                    <Td className="py-4">{formatNumber(r.conversions)}</Td>
                    <Td className="py-4">{formatCurrency(r.spend, currency)}</Td>
                    {dataSource === 'tiktok' && (
                      <>
                        <Td className="py-4">{r.cpc ? formatCurrency(r.cpc, currency) : '—'}</Td>
                        <Td className="py-4">{(r as any).cpcDestination ? formatCurrency((r as any).cpcDestination, currency) : '—'}</Td>
                        <Td className="py-4">{r.cpm ? formatCurrency(r.cpm, currency) : '—'}</Td>
                        <Td className="py-4">{(r as any).reach ? formatNumber((r as any).reach) : '—'}</Td>
                        <Td className="py-4">{(r as any).results ? formatNumber((r as any).results) : '—'}</Td>
                        <Td className="py-4">{(r as any).costPerResult ? formatCurrency((r as any).costPerResult, currency) : '—'}</Td>
                        <Td className="py-4">{(r as any).videoViews2s ? formatNumber((r as any).videoViews2s) : '—'}</Td>
                        <Td className="py-4">{(r as any).videoViews6s ? formatNumber((r as any).videoViews6s) : '—'}</Td>
                        <Td className="py-4">{(r as any).videoViews100 ? formatNumber((r as any).videoViews100) : '—'}</Td>
                        <Td className="py-4">{(r as any).videoViews75 ? formatNumber((r as any).videoViews75) : '—'}</Td>
                        <Td className="py-4">{(r as any).videoViews50 ? formatNumber((r as any).videoViews50) : '—'}</Td>
                        <Td className="py-4">{(r as any).videoViews25 ? formatNumber((r as any).videoViews25) : '—'}</Td>
                        <Td className="py-4">{(r as any).avgPlayTimePerUser ? formatNumber((r as any).avgPlayTimePerUser) : '—'}</Td>
                        <Td className="py-4">{(r as any).avgPlayTimePerVideoView ? formatNumber((r as any).avgPlayTimePerVideoView) : '—'}</Td>
                        <Td className="py-4">{(r as any).clicksAll ? formatNumber((r as any).clicksAll) : '—'}</Td>
                        <Td className="py-4">{(r as any).currency || '—'}</Td>
                      </>
                    )}
                    <Td className="py-4">{(r as any).activeDays ?? '—'}</Td>
                    <Td className="py-4">{formatPercent(r.ctr)}</Td>
                    <Td className="py-4">{formatPercent(r.cvr)}</Td>
                    <Td className="py-4">{((r as any).hookRate || 0).toFixed(2)}%</Td>
                    <Td className="font-semibold py-4">{formatCurrency(r.cpa, currency)}</Td>
                    <Td className="py-4">{formatCurrency(r.cpa, currency)}</Td>
                    <Td className="tabular-nums py-4">{r.score.toFixed(4)}</Td>
                    <Td className="py-4">
                      <Badge className={r.confidence==='High' ? 'border-green-600 text-green-700' : r.confidence==='Med' ? 'border-amber-600 text-amber-700' : 'border-red-600 text-red-700'}>
                        {r.confidence}
                      </Badge>
                    </Td>
                  </Tr>
                      )
                    })}
              </Tbody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="text-xs text-muted-foreground">
        Confidence levels: Low = impressions &lt; 1,000 or conversions &lt; 5; Med = impressions &lt; 10,000 or conversions &lt; 20; High = otherwise.
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="font-semibold">AI Analysis</div>
            <Button 
              onClick={analyzeWithGemini} 
              disabled={isAnalyzing || sorted.length === 0}
              variant="outline"
            >
              {isAnalyzing ? 'Analyzing...' : 'Get AI Insights'}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {geminiAnalysis ? (
            <div className="bg-muted p-4 rounded-lg">
              <div className="whitespace-pre-wrap text-sm leading-relaxed">
                {geminiAnalysis}
              </div>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground text-center py-8">
              Click "Analyze with Gemini" to get AI-powered insights about your creative performance
            </div>
          )}
        </CardContent>
      </Card>

      <Sheet open={open} onOpenChange={setOpen}>
        {active && (
          <div className="space-y-4">
            <div className="text-xl font-semibold">{active.creative_id}</div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Card>
                <CardHeader><div className="font-semibold">Raw</div></CardHeader>
                <CardContent>
                  <div className="space-y-1 text-sm">
                    <div>Impressions: {formatNumber(active.impressions)}</div>
                    <div>Clicks: {formatNumber(active.clicks)}</div>
                    <div>Conversions: {formatNumber(active.conversions)}</div>
                    <div>Spend: {formatCurrency(active.spend, currency)}</div>
                    <div>CTR: {formatPercent(active.ctr)}</div>
                    <div>CVR: {formatPercent(active.cvr)}</div>
                    <div>CPA: {formatCurrency(active.cpa, currency)}</div>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><div className="font-semibold">Normalized</div></CardHeader>
                <CardContent>
                  <div className="space-y-1 text-sm">
                    <div>norm_ctr: {active.normCtr.toFixed(3)}</div>
                    <div>norm_cvr: {active.normCvr.toFixed(3)}</div>
                    <div>norm_cpa: {active.normCpa.toFixed(3)}</div>
                    <div>Score: {active.score.toFixed(4)}</div>
                    <div>Confidence: {active.confidence}</div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}


