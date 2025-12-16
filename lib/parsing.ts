import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { FieldMapping, MappedRow, RawRow } from '@/types'
import { safeNumber } from './utils'

export function guessMapping(headers: string[]): FieldMapping {
  const lc = headers.map((h) => h.toLowerCase().trim())
  const find = (...candidates: string[]) => {
    for (const c of candidates) {
      const idx = lc.findIndex((h) => h === c || h.replace(/\s|_/g, '') === c.replace(/\s|_/g, ''))
      if (idx >= 0) return headers[idx] ?? ''
    }
    return ''
  }
  return {
    creative_id: find('campaign name', 'creative_id', 'creativeid', 'creative', 'ad name', 'ad_name'),
    impressions: find('impressions', 'impr', 'imps'),
    clicks: find('clicks (destination)', 'clicks', 'clk', 'clicks(destination)'),
    conversions: find('conversions', 'conv', 'results'),
    spend: find('cost', 'spend'),
    cpc: find('cpc', 'cost_per_click', 'cost per click'),
    cpm: find('cpm', 'cost_per_mille', 'cost per mille', 'cost per 1000'),
    active_days: find('active_days','activedays','active_days','total_active_days','days_active'),
    // TikTok Ads Manager fields
    campaign_name: find('campaign name', 'campaign_name', 'campaign'),
    advertising_objective: find('advertising objective', 'advertising_objective', 'objective'),
    ad_group_name: find('ad group name', 'ad_group_name', 'ad group', 'adgroup'),
    attribution_window: find('attribution window', 'attribution_window', 'attribution'),
    cpc_destination: find('cpc (destination)', 'cpc(destination)', 'cpc_destination'),
    reach: find('reach'),
    results: find('results'),
    cost_per_result: find('cost per result', 'cost_per_result', 'cpr'),
    video_views_2s: find('2-second video views', '2 second video views', 'video_views_2s', '2s video views'),
    video_views_6s: find('6-second video views', '6 second video views', 'video_views_6s', '6s video views'),
    video_views_100: find('video views at 100%', 'video views at 100', 'video_views_100', 'video views 100%'),
    video_views_75: find('video views at 75%', 'video views at 75', 'video_views_75', 'video views 75%'),
    video_views_50: find('video views at 50%', 'video views at 50', 'video_views_50', 'video views 50%'),
    video_views_25: find('video views at 25%', 'video views at 25', 'video_views_25', 'video views 25%'),
    avg_play_time_per_user: find('average play time per user', 'avg_play_time_per_user', 'avg play time per user'),
    avg_play_time_per_video_view: find('average play time per video view', 'avg_play_time_per_video_view', 'avg play time per video view'),
    clicks_all: find('clicks (all)', 'clicks(all)', 'clicks_all', 'clicks all'),
    currency: find('currency'),
  }
}

export function mapRow(raw: RawRow, mapping: FieldMapping): MappedRow | null {
  const creative_id = String(raw[mapping.creative_id] ?? '').trim()
  const impressions = safeNumber(raw[mapping.impressions])
  const clicks = safeNumber(raw[mapping.clicks])
  const conversions = safeNumber(raw[mapping.conversions])
  const spend = safeNumber(raw[mapping.spend])
  if (!creative_id || impressions === null || clicks === null || conversions === null || spend === null) {
    return null
  }
  const activeDays = mapping.active_days ? safeNumber(raw[mapping.active_days]) ?? undefined : undefined
  const _rawCpc = mapping.cpc ? safeNumber(raw[mapping.cpc]) ?? undefined : undefined
  const _rawCpm = mapping.cpm ? safeNumber(raw[mapping.cpm]) ?? undefined : undefined
  
  // Map TikTok Ads Manager fields
  const campaignName = mapping.campaign_name ? String(raw[mapping.campaign_name] ?? '').trim() || undefined : undefined
  const advertisingObjective = mapping.advertising_objective ? String(raw[mapping.advertising_objective] ?? '').trim() || undefined : undefined
  const adGroupName = mapping.ad_group_name ? String(raw[mapping.ad_group_name] ?? '').trim() || undefined : undefined
  const attributionWindow = mapping.attribution_window ? String(raw[mapping.attribution_window] ?? '').trim() || undefined : undefined
  const cpcDestination = mapping.cpc_destination ? safeNumber(raw[mapping.cpc_destination]) ?? undefined : undefined
  const reach = mapping.reach ? safeNumber(raw[mapping.reach]) ?? undefined : undefined
  const results = mapping.results ? safeNumber(raw[mapping.results]) ?? undefined : undefined
  const costPerResult = mapping.cost_per_result ? safeNumber(raw[mapping.cost_per_result]) ?? undefined : undefined
  const videoViews2s = mapping.video_views_2s ? safeNumber(raw[mapping.video_views_2s]) ?? undefined : undefined
  const videoViews6s = mapping.video_views_6s ? safeNumber(raw[mapping.video_views_6s]) ?? undefined : undefined
  const videoViews100 = mapping.video_views_100 ? safeNumber(raw[mapping.video_views_100]) ?? undefined : undefined
  const videoViews75 = mapping.video_views_75 ? safeNumber(raw[mapping.video_views_75]) ?? undefined : undefined
  const videoViews50 = mapping.video_views_50 ? safeNumber(raw[mapping.video_views_50]) ?? undefined : undefined
  const videoViews25 = mapping.video_views_25 ? safeNumber(raw[mapping.video_views_25]) ?? undefined : undefined
  const avgPlayTimePerUser = mapping.avg_play_time_per_user ? safeNumber(raw[mapping.avg_play_time_per_user]) ?? undefined : undefined
  const avgPlayTimePerVideoView = mapping.avg_play_time_per_video_view ? safeNumber(raw[mapping.avg_play_time_per_video_view]) ?? undefined : undefined
  const clicksAll = mapping.clicks_all ? safeNumber(raw[mapping.clicks_all]) ?? undefined : undefined
  const currency = mapping.currency ? String(raw[mapping.currency] ?? '').trim() || undefined : undefined
  
  return {
    creative_id,
    impressions,
    clicks,
    conversions,
    spend,
    activeDays,
    _rawCpc,
    _rawCpm,
    campaignName,
    advertisingObjective,
    adGroupName,
    attributionWindow,
    cpcDestination,
    reach,
    results,
    costPerResult,
    videoViews2s,
    videoViews6s,
    videoViews100,
    videoViews75,
    videoViews50,
    videoViews25,
    avgPlayTimePerUser,
    avgPlayTimePerVideoView,
    clicksAll,
    currency,
  }
}

export async function parseCsvFile(file: File): Promise<{ rows: RawRow[]; headers: string[] }>
{
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
      complete: (result) => {
        const rows = result.data as RawRow[]
        const headers = (result.meta.fields || []) as string[]
        resolve({ rows, headers })
      },
      error: (err) => reject(err),
    })
  })
}

export async function parseXlsxFile(file: File): Promise<{ rows: RawRow[]; headers: string[] }>
{
  const ab = await file.arrayBuffer()
  const wb = XLSX.read(ab, { type: 'array' })
  const wsName = wb.SheetNames[0]
  const ws = wb.Sheets[wsName as keyof typeof wb.Sheets]
  const json = XLSX.utils.sheet_to_json<RawRow>(ws as XLSX.WorkSheet, { defval: '' })
  const headers = Object.keys(json[0] || {})
  return { rows: json, headers }
}

export function buildCsv(data: Record<string, unknown>[]): string {
  return Papa.unparse(data)
}

export function googleSheetCsvExportUrl(shareUrl: string): string | null {
  try {
    const url = new URL(shareUrl)
    if (url.hostname !== 'docs.google.com') return null
    const match = url.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)
    if (!match) return null
    const id = match[1]
    return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv`
  } catch {
    return null
  }
}


