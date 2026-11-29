import { isCatch, lostDistanceLabels, type CatchRecord } from '../db/database'

export const rangeLevels = ['表層', '上層', '中層', '下層', 'ボトム'] as const
export const analysisFilters = { all: 'キャッチ＋バラシ', catch: 'キャッチのみ', lost: 'バラシのみ' } as const
export type AnalysisFilter = keyof typeof analysisFilters
export interface AnalysisCount { catches: number; lost: number }
export interface AnalysisBucket extends AnalysisCount { key: string; label: string }
type AnalysisRecord = Pick<CatchRecord, 'tripId' | 'resultType' | 'rangeLevel' | 'lostDistance'>

/** Pure, trip-scoped projection. Missing and unrecognized categories are never inferred. */
export function buildTripVisualAnalysis(tripId: number | undefined, records: readonly AnalysisRecord[]) {
  const ranges: AnalysisBucket[] = [...rangeLevels, '未設定', '不明'].map((label, index) => ({
    key: index < 5 ? label : index === 5 ? 'unset' : 'unknown', label, catches: 0, lost: 0,
  }))
  const distances: AnalysisBucket[] = [...Object.entries(lostDistanceLabels), ['unset', '未設定'], ['unknown', '不明']].map(([key, label]) => ({ key: key!, label: label!, catches: 0, lost: 0 }))
  let catchCount = 0, lostCount = 0
  for (const row of records) {
    if (tripId === undefined || row.tripId !== tripId) continue
    const caught = isCatch(row), kind = caught ? 'catches' : 'lost'
    if (caught) catchCount++
    else lostCount++
    const rangeIndex = rangeLevels.findIndex(level => level === row.rangeLevel)
    ranges[rangeIndex >= 0 ? rangeIndex : !row.rangeLevel?.trim() ? 5 : 6]![kind]++
    if (!caught) {
      const distance = distances.find((bucket, index) => index < 3 && bucket.key === row.lostDistance)
        ?? distances.find(bucket => bucket.key === (!row.lostDistance?.trim() ? 'unset' : 'unknown'))!
      distance.lost++
    }
  }
  const total = catchCount + lostCount
  return { catchCount, lostCount, total, successRate: total ? catchCount / total : null, ranges, distances }
}
export type TripVisualAnalysis = ReturnType<typeof buildTripVisualAnalysis>
export function successRateLabel(rate: number | null) { return rate === null ? '—' : `${Number((rate * 100).toFixed(1))}%` }
export function visibleAnalysisCount(bucket: AnalysisCount, filter: AnalysisFilter): AnalysisCount {
  return { catches: filter === 'lost' ? 0 : bucket.catches, lost: filter === 'catch' ? 0 : bucket.lost }
}
/** Bounded separately by result, preserving the exact totals in adjacent labels. */
export function analysisFishIcons(bucket: AnalysisCount, filter: AnalysisFilter = 'all') {
  const count = visibleAnalysisCount(bucket, filter), limit = 12
  return { catches: Math.min(limit, count.catches), lost: Math.min(limit, count.lost),
    extraCatches: Math.max(0, count.catches - limit), extraLost: Math.max(0, count.lost - limit) }
}
