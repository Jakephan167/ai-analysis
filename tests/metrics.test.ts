import { describe, it, expect } from 'vitest'
import { computeDerived, minMax, minMaxNormalize, scoreRows, confidenceFor } from '@/lib/metrics'

const weights = { wCpa: 0.5, wCtr: 0.3, wCvr: 0.2, volumeTempering: false }

describe('metrics', () => {
  it('computes CTR/CVR/CPA with guards', () => {
    const d = computeDerived({ creative_id: 'a', impressions: 0, clicks: 0, conversions: 0, spend: 10 })
    expect(d.ctr).toBe(0)
    expect(d.cvr).toBe(0)
    expect(d.cpa).toBe(10)
    const d2 = computeDerived({ creative_id: 'b', impressions: 100, clicks: 10, conversions: 2, spend: 50 })
    expect(d2.ctr).toBeCloseTo(0.1)
    expect(d2.cvr).toBeCloseTo(0.2)
    expect(d2.cpa).toBeCloseTo(25)
  })

  it('minmax normalization handles constant series', () => {
    const mm = minMax([5,5,5])
    expect(mm.constant).toBe(true)
    expect(minMaxNormalize(5, mm)).toBe(0.5)
  })

  it('scores rows and inverts CPA', () => {
    const rows = [
      { creative_id: 'a', impressions: 1000, clicks: 100, conversions: 10, spend: 100 },
      { creative_id: 'b', impressions: 1000, clicks: 50, conversions: 5, spend: 200 },
    ]
    const { scored } = scoreRows(rows, weights)
    expect(scored).toHaveLength(2)
    // a should have better CTR/CVR/CPA than b overall
    const a = scored.find((r) => r.creative_id === 'a')!
    const b = scored.find((r) => r.creative_id === 'b')!
    expect(a.score).toBeGreaterThan(b.score)
  })

  it('confidence thresholds', () => {
    expect(confidenceFor({ creative_id: 'x', impressions: 999, clicks: 0, conversions: 0, spend: 0 }).confidence).toBe('Low')
    expect(confidenceFor({ creative_id: 'x', impressions: 5000, clicks: 0, conversions: 0, spend: 0 }).confidence).toBe('Med')
    expect(confidenceFor({ creative_id: 'x', impressions: 20000, clicks: 0, conversions: 0, spend: 0 }).confidence).toBe('High')
  })
})


