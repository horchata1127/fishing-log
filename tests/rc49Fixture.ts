/** Synthetic records matching the supplied aggregate expectations; no personal backup data. */
export function rc49Fixture() {
  const data: Record<string, any[]> = Object.fromEntries(['trips', 'catches', 'tripEvents', 'lureManufacturers', 'lureSeries', 'lureModels', 'lureVariants', 'myLures', 'rods', 'reels', 'lines', 'tackleSets'].map(name => [name, []]))
  data.trips = [15, 19, 20].map(id => ({ id, fishingAreaName: `RC49分析テスト${id}`, fishingDate: '2026-11-29', fishingStyle: 'AREA_TROUT', startedAt: '2026-11-29T00:00:00.000Z', endedAt: '2026-11-29T04:00:00.000Z' }))
  delete data.trips[2]!.endedAt
  let id = 1
  const add = (tripId: number, count: number, rangeLevel?: string, lostDistance?: string) => {
    for (let n = 0; n < count; n++) data.catches!.push({ id: id++, tripId, caughtAt: '2026-11-29T01:00:00.000Z', lureName: '分析用スプーン', lureColor: '緑', ...(rangeLevel ? { rangeLevel } : {}), ...(lostDistance ? { resultType: 'lost', lostDistance } : {}) })
  }
  add(19, 11, '上層'); add(19, 1, '中層'); add(19, 1, '下層')
  add(19, 6, '上層', 'offshore'); add(19, 1, undefined, 'offshore')
  add(15, 11, '上層'); add(15, 5, '上層', 'near'); add(15, 1, '上層', 'offshore')
  return { format: 'fishing-log-backup', version: 4, exportedAt: '2026-11-29T06:00:00.000Z', data }
}
