export type RawRow = Record<string, string | number | null | undefined>

export interface RequiredFields {
  creative_id: string
  impressions: number
  clicks: number
  conversions: number
  spend: number
}

export interface MappedRow extends RequiredFields {}
// Optional temporal fields if provided by dataset
export interface MappedRow {
  activeDays?: number
  // Note: cpc and cpm are computed in DerivedMetrics, not stored here to avoid type conflicts
  // TikTok Ads Manager fields
  campaignName?: string
  advertisingObjective?: string
  adGroupName?: string
  attributionWindow?: string
  cpcDestination?: number
  reach?: number
  results?: number
  costPerResult?: number
  videoViews2s?: number
  videoViews6s?: number
  videoViews100?: number
  videoViews75?: number
  videoViews50?: number
  videoViews25?: number
  avgPlayTimePerUser?: number
  avgPlayTimePerVideoView?: number
  clicksAll?: number
  currency?: string
  // Store raw cpc/cpm values if provided (used for computation, but DerivedMetrics always has final values)
  _rawCpc?: number
  _rawCpm?: number
}

export interface DerivedMetrics {
  ctr: number // clicks / impressions
  cvr: number // conversions / clicks
  cpa: number // cost / conversions (0 if conversions = 0)
  hookRate: number // (2-second video views / impressions) x 100
  cpc: number // spend / clicks
  cpm: number // spend / (impressions/1000)
  conversions: number // conversions count
  volumeAdjustment: number // log10(max(impressions,1) + 1)
  spend: number // total spend
  spendPercentage: number // percentage of total spend
}

export interface NormalizedMetrics {
  normCtr: number
  normCvr: number
  normCpa: number // inverted
  normCpc: number // inverted
  normCpm: number // inverted
  normConversions: number
}

export type Confidence = 'Low' | 'Med' | 'High'

export interface ScoredRow extends MappedRow, DerivedMetrics, NormalizedMetrics {
  score: number
  confidence: Confidence
  lowConfidenceReasons: string[]
}

export interface WeightConfig {
  wCpa: number
  wCtr: number
  wCvr: number
  wConversions: number
  volumeTempering: boolean
}

export interface FieldMapping {
  creative_id: string
  impressions: string
  clicks: string
  conversions: string
  spend: string
  cpc?: string
  cpm?: string
  active_days?: string
  // TikTok Ads Manager fields
  campaign_name?: string
  advertising_objective?: string
  ad_group_name?: string
  attribution_window?: string
  cpc_destination?: string
  reach?: string
  results?: string
  cost_per_result?: string
  video_views_2s?: string
  video_views_6s?: string
  video_views_100?: string
  video_views_75?: string
  video_views_50?: string
  video_views_25?: string
  avg_play_time_per_user?: string
  avg_play_time_per_video_view?: string
  clicks_all?: string
  currency?: string
}

export type Currency = 'USD' | 'EUR' | 'GBP' | 'JPY'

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


