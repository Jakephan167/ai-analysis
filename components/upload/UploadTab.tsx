'use client'

import { useCallback, useMemo, useState } from 'react'
import { Button, Card, CardContent, CardHeader, Input, Table, Tbody, Td, Th, Thead, Tr } from '@/components/ui'
import { parseCsvFile, parseXlsxFile, guessMapping, mapRow, googleSheetCsvExportUrl } from '@/lib/parsing'
import { useAppStore } from '@/store'
import { FieldMapping, RawRow } from '@/types'
import { formatNumber } from '@/lib/utils'

type DataSource = 'ttcx' | 'tiktok'

export default function UploadTab({ onNext }: { onNext: () => void }) {
  const { setHeaders, setData, mapping, setMapping, dataSource, setDataSource } = useAppStore()
  const [rawRows, setRawRows] = useState<RawRow[]>([])
  const [headers, setHeadersLocal] = useState<string[]>([])
  const [gsUrl, setGsUrl] = useState('')
  const [error, setError] = useState<string | null>(null)

  const onFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setError(null)
    const file = files.item(0)
    if (!file) return
    try {
      let parsed: { rows: RawRow[]; headers: string[] }
      if (file.name.toLowerCase().endsWith('.csv')) parsed = await parseCsvFile(file)
      else parsed = await parseXlsxFile(file)
      setRawRows(parsed.rows)
      setHeadersLocal(parsed.headers)
      setHeaders(parsed.headers)
      if (!mapping) setMapping(guessMapping(parsed.headers))
    } catch (e: any) {
      setError(e?.message || 'Failed to parse file')
    }
  }, [mapping, setHeaders, setMapping])

  const handleGoogle = useCallback(async () => {
    setError(null)
    const exportUrl = googleSheetCsvExportUrl(gsUrl)
    if (!exportUrl) {
      setError('Invalid Google Sheets URL')
      return
    }
    try {
      const res = await fetch(exportUrl)
      if (!res.ok) throw new Error('Failed to fetch CSV export (CORS may block).')
      const text = await res.text()
      const blob = new Blob([text], { type: 'text/csv' })
      const file = new File([blob], 'sheet.csv', { type: 'text/csv' })
      const parsed = await parseCsvFile(file)
      setRawRows(parsed.rows)
      setHeadersLocal(parsed.headers)
      setHeaders(parsed.headers)
      if (!mapping) setMapping(guessMapping(parsed.headers))
    } catch (e: any) {
      setError(e?.message || 'Unable to fetch Google Sheet. Copy the CSV export URL and open it directly to download, then upload here.')
    }
  }, [gsUrl, mapping, setHeaders, setMapping])

  const [localMapping, setLocalMapping] = useState<FieldMapping | null>(null)
  const effectiveMapping = localMapping || mapping || (headers.length ? guessMapping(headers) : null)

  const mappedPreview = useMemo(() => {
    if (!effectiveMapping) return { rows: [], dropped: 0 }
    const rows = rawRows.slice(0, 50).map((r) => mapRow(r, effectiveMapping)).filter(Boolean) as any[]
    const dropped = rawRows.slice(0, 50).length - rows.length
    return { rows, dropped }
  }, [rawRows, effectiveMapping])

  const commitMappingAndData = () => {
    if (!effectiveMapping) return
    const mapped: any[] = []
    let dropped = 0
    for (const r of rawRows) {
      const mr = mapRow(r, effectiveMapping)
      if (mr) mapped.push(mr)
      else dropped++
    }
    setMapping(effectiveMapping)
    setData(mapped, dropped)
    onNext()
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="font-semibold">Data Source & Upload</div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <div className="text-sm font-medium">Select Data Source</div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setDataSource('ttcx')}
                className={`p-4 rounded-xl border-2 transition-all ${
                  dataSource === 'ttcx' 
                    ? 'border-blue-500 bg-blue-50 text-blue-700' 
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="font-semibold">TTCX</div>
                <div className="text-xs text-muted-foreground mt-1">
                  Standard creative analysis without spend metrics
                </div>
              </button>
              <button
                onClick={() => setDataSource('tiktok')}
                className={`p-4 rounded-xl border-2 transition-all ${
                  dataSource === 'tiktok' 
                    ? 'border-blue-500 bg-blue-50 text-blue-700' 
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="font-semibold">TikTok Ads Manager</div>
                <div className="text-xs text-muted-foreground mt-1">
                  Enhanced analysis with spend and spend percentage
                </div>
              </button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="text-sm font-medium">Local file</div>
              <Input type="file" accept=".csv,.xlsx" onChange={(e) => onFiles(e.target.files)} />
            </div>
            <div className="space-y-2">
              <div className="text-sm font-medium">Google Sheet share URL</div>
              <div className="flex gap-2">
                <Input placeholder="https://docs.google.com/spreadsheets/d/..." value={gsUrl} onChange={(e) => setGsUrl(e.target.value)} />
                <Button onClick={handleGoogle}>Fetch</Button>
              </div>
              <div className="text-xs text-muted-foreground">If blocked by CORS, open the CSV export URL in a new tab to download and upload here.</div>
            </div>
          </div>
          {error && <div className="text-sm text-red-600">{error}</div>}
        </CardContent>
      </Card>

      {headers.length > 0 && (
        <Card>
          <CardHeader>
            <div className="font-semibold">Field Mapping</div>
            <div className="text-sm text-muted-foreground">
              {dataSource === 'ttcx' 
                ? 'TTCX: Standard fields for creative analysis' 
                : 'TikTok Ads Manager: Enhanced fields with spend metrics'
              }
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Required Fields */}
            <div>
              <div className="text-sm font-medium mb-2">Required Fields</div>
              <div className="grid gap-3 sm:grid-cols-4">
                {dataSource === 'tiktok' ? (
                  <>
                    {([
                      { key: 'creative_id', label: 'Campaign name' },
                      { key: 'impressions', label: 'Impressions' },
                      { key: 'clicks', label: 'Clicks (destination)' },
                      { key: 'conversions', label: 'Conversions' },
                      { key: 'spend', label: 'Cost' },
                    ] as const).map(({ key, label }) => (
                      <div key={key} className="space-y-1">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
                        <select
                          className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                          value={(effectiveMapping as any)?.[key] || ''}
                          onChange={(e) => setLocalMapping({ ...(effectiveMapping as FieldMapping), [key]: e.target.value })}
                        >
                          <option value="">—</option>
                          {headers.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                    {(['creative_id','impressions','clicks','conversions','spend'] as const).map((key) => (
                      <div key={key} className="space-y-1">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">{key}</div>
                        <select
                          className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                          value={(effectiveMapping as any)?.[key] || ''}
                          onChange={(e) => setLocalMapping({ ...(effectiveMapping as FieldMapping), [key]: e.target.value })}
                        >
                          <option value="">—</option>
                          {headers.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>

            {/* TikTok Ads Manager Fields */}
            {dataSource === 'tiktok' && (
              <>
                <div>
                  <div className="text-sm font-medium mb-2">Campaign & Ad Group</div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    {([
                      { key: 'campaign_name', label: 'Campaign name' },
                      { key: 'advertising_objective', label: 'Advertising objective' },
                      { key: 'ad_group_name', label: 'Ad group name' },
                      { key: 'attribution_window', label: 'Attribution window' },
                    ] as const).map(({ key, label }) => (
                      <div key={key} className="space-y-1">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
                        <select
                          className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                          value={(effectiveMapping as any)?.[key] || ''}
                          onChange={(e) => setLocalMapping({ ...(effectiveMapping as any), [key]: e.target.value } as any)}
                        >
                          <option value="">—</option>
                          {headers.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-medium mb-2">Metrics</div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    {([
                      { key: 'cpc_destination', label: 'CPC (destination)' },
                      { key: 'cpm', label: 'CPM' },
                      { key: 'reach', label: 'Reach' },
                      { key: 'results', label: 'Results' },
                      { key: 'cost_per_result', label: 'Cost per result' },
                      { key: 'clicks_all', label: 'Clicks (all)' },
                      { key: 'currency', label: 'Currency' },
                    ] as const).map(({ key, label }) => (
                      <div key={key} className="space-y-1">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
                        <select
                          className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                          value={(effectiveMapping as any)?.[key] || ''}
                          onChange={(e) => setLocalMapping({ ...(effectiveMapping as any), [key]: e.target.value } as any)}
                        >
                          <option value="">—</option>
                          {headers.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-medium mb-2">Video Views</div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    {([
                      { key: 'video_views_2s', label: '2-second video views' },
                      { key: 'video_views_6s', label: '6-second video views' },
                      { key: 'video_views_100', label: 'Video views at 100%' },
                      { key: 'video_views_75', label: 'Video views at 75%' },
                      { key: 'video_views_50', label: 'Video views at 50%' },
                      { key: 'video_views_25', label: 'Video views at 25%' },
                    ] as const).map(({ key, label }) => (
                      <div key={key} className="space-y-1">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
                        <select
                          className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                          value={(effectiveMapping as any)?.[key] || ''}
                          onChange={(e) => setLocalMapping({ ...(effectiveMapping as any), [key]: e.target.value } as any)}
                        >
                          <option value="">—</option>
                          {headers.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-medium mb-2">Play Time</div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    {([
                      { key: 'avg_play_time_per_user', label: 'Average play time per user' },
                      { key: 'avg_play_time_per_video_view', label: 'Average play time per video view' },
                    ] as const).map(({ key, label }) => (
                      <div key={key} className="space-y-1">
                        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
                        <select
                          className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                          value={(effectiveMapping as any)?.[key] || ''}
                          onChange={(e) => setLocalMapping({ ...(effectiveMapping as any), [key]: e.target.value } as any)}
                        >
                          <option value="">—</option>
                          {headers.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Optional Fields (for TTCX) */}
            {dataSource === 'ttcx' && (
              <div>
                <div className="text-sm font-medium mb-2">Optional Fields</div>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="space-y-1">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">cpc (optional)</div>
                    <select
                      className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                      value={(effectiveMapping as any)?.cpc || ''}
                      onChange={(e) => setLocalMapping({ ...(effectiveMapping as any), cpc: e.target.value } as any)}
                    >
                      <option value="">—</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">cpm (optional)</div>
                    <select
                      className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                      value={(effectiveMapping as any)?.cpm || ''}
                      onChange={(e) => setLocalMapping({ ...(effectiveMapping as any), cpm: e.target.value } as any)}
                    >
                      <option value="">—</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">active days</div>
                    <select
                      className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                      value={(effectiveMapping as any)?.active_days || ''}
                      onChange={(e) => setLocalMapping({ ...(effectiveMapping as any), active_days: e.target.value } as any)}
                    >
                      <option value="">—</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <Button onClick={commitMappingAndData} disabled={!effectiveMapping}>Use Mapping</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {mappedPreview.rows.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="font-semibold">Preview (first 50 rows)</div>
              <div className="text-sm text-muted-foreground">Dropped in preview: {mappedPreview.dropped}</div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <Thead>
                  <Tr>
                    <Th>Creative</Th>
                    <Th>Impr</Th>
                    <Th>Clicks</Th>
                    <Th>Convs</Th>
                    <Th>Spend</Th>
                    {dataSource === 'tiktok' && (
                      <>
                        <Th>Campaign</Th>
                        <Th>Ad Group</Th>
                        <Th>Objective</Th>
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
                  </Tr>
                </Thead>
                <Tbody>
                  {mappedPreview.rows.map((r: any) => (
                    <Tr key={r.creative_id}>
                      <Td className="font-medium">{r.creative_id}</Td>
                      <Td>{formatNumber(r.impressions)}</Td>
                      <Td>{formatNumber(r.clicks)}</Td>
                      <Td>{formatNumber(r.conversions)}</Td>
                      <Td>{formatNumber(r.spend)}</Td>
                      {dataSource === 'tiktok' && (
                        <>
                          <Td>{r.campaignName || '—'}</Td>
                          <Td>{r.adGroupName || '—'}</Td>
                          <Td>{r.advertisingObjective || '—'}</Td>
                          <Td>{r.cpcDestination ? formatNumber(r.cpcDestination) : '—'}</Td>
                          <Td>{r.cpcDestination ? formatNumber(r.cpcDestination) : '—'}</Td>
                          <Td>{r.cpm ? formatNumber(r.cpm) : '—'}</Td>
                          <Td>{r.reach ? formatNumber(r.reach) : '—'}</Td>
                          <Td>{r.results ? formatNumber(r.results) : '—'}</Td>
                          <Td>{r.costPerResult ? formatNumber(r.costPerResult) : '—'}</Td>
                          <Td>{r.videoViews2s ? formatNumber(r.videoViews2s) : '—'}</Td>
                          <Td>{r.videoViews6s ? formatNumber(r.videoViews6s) : '—'}</Td>
                          <Td>{r.videoViews100 ? formatNumber(r.videoViews100) : '—'}</Td>
                          <Td>{r.videoViews75 ? formatNumber(r.videoViews75) : '—'}</Td>
                          <Td>{r.videoViews50 ? formatNumber(r.videoViews50) : '—'}</Td>
                          <Td>{r.videoViews25 ? formatNumber(r.videoViews25) : '—'}</Td>
                          <Td>{r.avgPlayTimePerUser ? formatNumber(r.avgPlayTimePerUser) : '—'}</Td>
                          <Td>{r.avgPlayTimePerVideoView ? formatNumber(r.avgPlayTimePerVideoView) : '—'}</Td>
                          <Td>{r.clicksAll ? formatNumber(r.clicksAll) : '—'}</Td>
                          <Td>{r.currency || '—'}</Td>
                        </>
                      )}
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}


