import Dexie, { type EntityTable, type Table } from 'dexie'
import type { FlatOfficialFacility, FlatOfficialZone, UserFacility, UserZone, AppliedMaster } from '../utils/facilityMaster'

export type FishingStyle =
  | 'AREA_TROUT'
  | 'CHUBBING'
  | 'NATIVE_TROUT'
  | 'BASS'
  | 'OTHER'

// Summary records never acquire invented event timestamps or fish-level records.
interface SummaryTrip {
  externalId: string
  fishingDate: string
  facilityIdCandidate?: string | null
  facilityId?: string
  catchCount: number
  recordGranularity: 'summary'
  source: string
  startedAt?: null
  endedAt?: null
  lostCount?: null
}
export type HistoricalTrip = SummaryTrip & (
  { entryKind?: undefined; fishingStyle: FishingStyle; fishingAreaName: string; importBatchId?: string } |
  { entryKind: 'manual'; fishingStyle?: FishingStyle; fishingAreaName?: string; importBatchId?: never }
)
export type ReviewJson = null | boolean | number | string | ReviewJson[] | { [key: string]: ReviewJson }
export interface ArchivedReview {
  reviewId: string
  title: string
  analyst: string
  kind: 'original' | 'independent' | 'comparison' | 'owner'
  asOf: string
  periodStart: string
  periodEnd: string
  dataScope: string
  definitions: string[]
  limitations: string[]
  sources: string[]
  relatedReviewIds: string[]
  snapshot: ReviewJson
  annotations: { at: string; text: string }[]
  revisions: { at: string; snapshot: ReviewJson }[]
  importBatchId?: string
}
export interface HistoryImportBatch { id: string; importedAt: string; externalIds: string[]; reviewIds: string[] }
export const historyTableNames = ['historicalTrips', 'archivedReviews', 'historyImportBatches'] as const
export function historyDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value
}
export function reviewText(value: unknown): value is string { return typeof value === 'string' && !!value.trim() && value.length <= 20000 }
export function validateHistoricalTrip(value: unknown): asserts value is HistoricalTrip {
  const t = value as HistoricalTrip | undefined
  if (!t || typeof t !== 'object' || Array.isArray(t) || !reviewText(t.externalId) || !historyDate(t.fishingDate) ||
    !Number.isSafeInteger(t.catchCount) || t.catchCount < 0 || t.recordGranularity !== 'summary' || !reviewText(t.source) ||
    t.startedAt != null || t.endedAt != null || t.lostCount != null ||
    t.facilityIdCandidate != null && !reviewText(t.facilityIdCandidate) || t.facilityId !== undefined && !reviewText(t.facilityId) ||
    t.importBatchId !== undefined && !reviewText(t.importBatchId)) throw new Error('旧釣行の日付・外部ID・釣り種・捕獲数・集計形式が不正です。')
  const validStyle = t.fishingStyle !== undefined && ['AREA_TROUT','CHUBBING','NATIVE_TROUT','BASS','OTHER'].includes(t.fishingStyle)
  if (t.entryKind === 'manual') {
    if (t.importBatchId !== undefined || t.facilityIdCandidate !== undefined || t.fishingAreaName !== undefined && !reviewText(t.fishingAreaName) ||
      t.fishingStyle !== undefined && !validStyle) throw new Error('事後登録の施設・釣り種・取込情報が不正です。')
  } else if (t.entryKind !== undefined || !validStyle || !reviewText(t.fishingAreaName)) {
    throw new Error('旧釣行の施設名・釣り種が不正です。')
  }
  const allowed = ['externalId','fishingDate','fishingStyle','fishingAreaName','facilityIdCandidate','facilityId','catchCount','recordGranularity','source','startedAt','endedAt','lostCount','importBatchId','entryKind']
  if (Object.keys(t).some(k => !allowed.includes(k))) throw new Error('旧釣行に未対応フィールドがあります。欠損データは補完できません。')
}

export const ledgerTableNames = ['tripExpenses', 'gearPurchaseEvents', 'budgetSettings'] as const
export const expenseFields = ['permitYen', 'trainYen', 'taxiYen', 'busYen', 'tollYen', 'fuelYen', 'lodgingYen', 'foodYen'] as const
const publicTransportFields = ['trainYen', 'taxiYen', 'busYen'] as const
const motorcycleFields = ['tollYen', 'fuelYen'] as const
type TripExpenseAmounts = Partial<Record<typeof expenseFields[number], number>>
export type TripExpenseKey = ['detail', number] | ['summary', string]
export type TripExpense = TripExpenseAmounts & (
  { tripKind: 'detail'; tripId: number } | { tripKind: 'summary'; tripId: string }
) & {
  transport?: 'motorcycle' | 'public' | 'mixed' | 'none'
  updatedAt: string
  confirmedAt?: string
}
export interface GearPurchaseEvent {
  id: string
  purchaseDate: string
  amountYen: number
  memo?: string
}
export interface BudgetChange {
  beforeYen: number
  afterYen: number
  changedAt: string
  reason: string
}
export interface BudgetSettings {
  year: number
  annualBudgetYen: number
  annualTripGoal: number
  changes: BudgetChange[]
}

function ledgerRow(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
    Object.keys(value).some(key => !fields.includes(key))) throw new Error('元帳のフィールドが不正です。')
  return value as Record<string, unknown>
}
function nonnegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}
function ledgerTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
}
export function addYen(total: number, amount: number): number {
  if (!nonnegativeInteger(total) || !nonnegativeInteger(amount) || !Number.isSafeInteger(total + amount)) {
    throw new Error('元帳の金額または合計が安全な整数の範囲を超えています。')
  }
  return total + amount
}
export function tripExpenseTotal(expense: TripExpenseAmounts): number {
  return expenseFields.reduce((total, field) => addYen(total, expense[field] ?? 0), 0)
}
export function validateTripExpense(value: unknown): asserts value is TripExpense {
  const row = ledgerRow(value, ['tripKind', 'tripId', 'transport', 'updatedAt', 'confirmedAt', ...expenseFields])
  if (row.tripKind === 'detail' ? !nonnegativeInteger(row.tripId) || row.tripId === 0 :
    row.tripKind !== 'summary' || !reviewText(row.tripId)) throw new Error('費用の釣行参照が不正です。')
  if (!ledgerTimestamp(row.updatedAt) ||
    row.confirmedAt !== undefined && (!ledgerTimestamp(row.confirmedAt) || row.confirmedAt > row.updatedAt)) {
    throw new Error('費用の更新・確認日時が不正です。')
  }
  if (row.transport !== undefined && !['motorcycle', 'public', 'mixed', 'none'].some(kind => kind === row.transport)) {
    throw new Error('費用の交通区分が不正です。')
  }
  if ((row.transport === 'none' || row.transport === 'motorcycle') && publicTransportFields.some(field => row[field] !== undefined) ||
    (row.transport === 'none' || row.transport === 'public') && motorcycleFields.some(field => row[field] !== undefined)) {
    throw new Error('交通区分に含まれない費用項目があります。')
  }
  if (expenseFields.some(field => row[field] !== undefined && !nonnegativeInteger(row[field]))) {
    throw new Error('釣行費用は非負の安全な円整数で指定してください。')
  }
  tripExpenseTotal(row as TripExpenseAmounts)
}
export function validateGearPurchaseEvent(value: unknown): asserts value is GearPurchaseEvent {
  const row = ledgerRow(value, ['id', 'purchaseDate', 'amountYen', 'memo'])
  if (!reviewText(row.id) || !historyDate(row.purchaseDate) || !nonnegativeInteger(row.amountYen) ||
    row.memo !== undefined && (typeof row.memo !== 'string' || row.memo.length > 20000)) {
    throw new Error('釣具購入のID・購入日・金額・メモが不正です。')
  }
}
export function validateBudgetSettings(value: unknown): asserts value is BudgetSettings {
  const row = ledgerRow(value, ['year', 'annualBudgetYen', 'annualTripGoal', 'changes'])
  if (!nonnegativeInteger(row.year) || row.year < 2027 || row.year > 9999 ||
    !nonnegativeInteger(row.annualBudgetYen) || !nonnegativeInteger(row.annualTripGoal) || !Array.isArray(row.changes)) {
    throw new Error('年度予算の年度・金額・釣行目標・変更履歴が不正です。')
  }
  let previous: BudgetChange | undefined
  for (const value of row.changes) {
    const change = ledgerRow(value, ['beforeYen', 'afterYen', 'changedAt', 'reason'])
    if (!nonnegativeInteger(change.beforeYen) || !nonnegativeInteger(change.afterYen) ||
      !ledgerTimestamp(change.changedAt) || !reviewText(change.reason) ||
      previous && (change.beforeYen !== previous.afterYen || change.changedAt < previous.changedAt)) {
      throw new Error('年度予算の変更履歴が不正です。')
    }
    previous = { beforeYen: change.beforeYen, afterYen: change.afterYen, changedAt: change.changedAt, reason: change.reason }
  }
  if (previous && previous.afterYen !== row.annualBudgetYen) throw new Error('年度予算と最新の変更履歴が一致しません。')
}
export function validateReviewJson(value: unknown, depth = 0): asserts value is ReviewJson {
  if (depth > 30) throw new Error('レビューの階層が深すぎます。')
  if (value === null || typeof value === 'boolean' || typeof value === 'string' && value.length <= 1000000 || typeof value === 'number' && Number.isFinite(value)) return
  if (Array.isArray(value)) { if (value.length > 10000) throw new Error('レビューが大きすぎます。'); value.forEach(v => validateReviewJson(v,depth+1)); return }
  if (value && typeof value === 'object' && [Object.prototype,null].includes(Object.getPrototypeOf(value))) {
    for (const [k,v] of Object.entries(value)) { if (['__proto__','constructor','prototype'].includes(k)) throw new Error('レビューのキーが不正です。'); validateReviewJson(v,depth+1) }
    return
  }
  throw new Error('レビューには有限のJSON値が必要です。')
}
export function validateArchivedReview(value: unknown): asserts value is ArchivedReview {
  const r = value as ArchivedReview | undefined
  if (!r || !['reviewId','title','analyst','dataScope'].every(k=>reviewText(r[k as keyof ArchivedReview])) ||
    !['original','independent','comparison','owner'].includes(r.kind) || !historyDate(r.asOf) || !historyDate(r.periodStart) || !historyDate(r.periodEnd) || r.periodEnd < r.periodStart ||
    !['definitions','limitations','sources','relatedReviewIds'].every(k=>Array.isArray(r[k as keyof ArchivedReview]) && (r[k as keyof ArchivedReview] as unknown[]).every(reviewText)) ||
    !Array.isArray(r.annotations) || !Array.isArray(r.revisions) || r.importBatchId !== undefined && !reviewText(r.importBatchId)) throw new Error('レビューのID・分析者・期間・出典が不正です。')
  validateReviewJson(r.snapshot)
  for (const a of r.annotations) if (!a || !reviewText(a.text) || !reviewText(a.at) || !Number.isFinite(Date.parse(a.at))) throw new Error('レビュー追記が不正です。')
  for (const a of r.revisions) { if (!a || !reviewText(a.at) || !Number.isFinite(Date.parse(a.at))) throw new Error('レビュー履歴が不正です。'); validateReviewJson(a.snapshot) }
}
export function validateHistoryBatch(value: unknown): asserts value is HistoryImportBatch {
  const b = value as HistoryImportBatch | undefined
  if (!b || !reviewText(b.id) || !reviewText(b.importedAt) || !Number.isFinite(Date.parse(b.importedAt)) ||
    ![b.externalIds,b.reviewIds].every(a=>Array.isArray(a) && a.every(reviewText) && new Set(a).size === a.length)) throw new Error('移行履歴が不正です。')
}

export interface FishingTrip {
  id?: number
  fishingAreaName: string
  /** Device-local calendar day (YYYY-MM-DD), not a UTC timestamp. */
  fishingDate: string
  fishingStyle: FishingStyle
  weather?: string
  temperatureC?: number
  waterTemperatureC?: number
  startedAt: Date
  endedAt?: Date
  memo?: string
  summaryMvp?: TripSummaryMvp
  tackleSetIds?: number[]
  facilityId?: string
  currentZoneId?: string
}

export interface TripSummaryMvp { name: string; color?: string; provisional?: boolean }
export function validateTripSummaryMvp(value: unknown): asserts value is TripSummaryMvp {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('MVPの形式が不正です。')
  const row = value as Record<string, unknown>
  if (typeof row.name !== 'string' || !row.name.trim() || row.name.length > 200 ||
      (row.color !== undefined && (typeof row.color !== 'string' || row.color.length > 200)) ||
      (row.provisional !== undefined && typeof row.provisional !== 'boolean')) throw new Error('MVPのルアー名・カラーを確認してください。')
}

export const skyLabels = { sunny: '☀️ 晴れ', hazy: '🌤️ 薄曇り', cloudy: '☁️ 曇り', rain: '🌧️ 雨' } as const
export const windLabels = { calm: '無風', light: '弱い', moderate: '普通', strong: '強い' } as const
export const weatherChangeLabels = {
  sunAppeared: '☀️ 日が出た', sunHidden: '🌥️ 日が陰った', clouding: '☁️ 曇ってきた',
  rainStarted: '🌧️ 雨が降り始めた', rainStopped: '🌤️ 雨が止んだ', windStarted: '💨 風が吹き始めた',
  windStronger: '🌬️ 風が強まった', windWeaker: '🍃 風が弱まった', windStopped: '風が止んだ',
  windTurned: '風向きが変わった', waterCloudier: '水が濁ってきた', waterClearer: '濁りが薄くなった',
  flowStronger: '流れが強まった', flowWeaker: '流れが弱まった',
} as const
export interface WeatherObservation {
  source: 'observed'
  sky?: keyof typeof skyLabels
  wind?: keyof typeof windLabels
  changes: (keyof typeof weatherChangeLabels)[]
  note?: string
}
export function validateWeatherObservation(value: unknown): asserts value is WeatherObservation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('気象記録の形式が不正です。')
  const row = value as Record<string, unknown>
  if (row.source !== 'observed' || !Array.isArray(row.changes) || new Set(row.changes).size !== row.changes.length ||
      row.changes.some(key => typeof key !== 'string' || !Object.hasOwn(weatherChangeLabels, key)) ||
      (row.sky !== undefined && (typeof row.sky !== 'string' || !Object.hasOwn(skyLabels, row.sky))) ||
      (row.wind !== undefined && (typeof row.wind !== 'string' || !Object.hasOwn(windLabels, row.wind))) ||
      (row.note !== undefined && typeof row.note !== 'string') ||
      (!row.sky && !row.wind && !row.changes.length && !(typeof row.note === 'string' && row.note.trim()))) throw new Error('気象条件または変化を選択してください。')
}
export function observationLabel(value?: WeatherObservation) {
  return value ? [value.sky ? skyLabels[value.sky] : '', value.wind ? `風：${windLabels[value.wind]}` : '', ...value.changes.map(key => weatherChangeLabels[key])].filter(Boolean).join('・') || '気象メモ' : '未入力'
}
export type TripEventType = 'stocking' | 'pellet' | 'weather' | 'position'

export interface TripEvent {
  id?: number
  tripId: number
  type: TripEventType
  weatherObservation?: WeatherObservation
  occurredAt: Date
  timePrecision?: 'exact' | 'approximate' | 'unknown'
  note?: string
  facilityId?: string
  zoneId?: string
  zoneName?: string
  fishingPosition?: FishingPosition
}

export interface MapPoint { x: number; y: number }
export interface ShoreAnchor { segment: number; t: number }
export interface WaterFeature { id: string; type: 'inlet' | 'outlet'; anchor: ShoreAnchor; label?: string; memo?: string }
export interface AreaMap {
  id: string; facilityId: string; zoneId: string; name: string
  // Clockwise from map-up. Absence is unconfigured; even an explicit 0 is manual, not measured.
  northAngle?: number
  waterType: 'pond' | 'river'; templateId: string; outline: MapPoint[]; features: WaterFeature[]
  revision: number; createdAt: string; updatedAt: string; deletedAt?: string
}
export interface FishingPosition {
  mapId: string; snapshot: AreaMap; anchor: ShoreAnchor; position: MapPoint; castDirection?: number
}

export function shorePoint(outline: MapPoint[], anchor: ShoreAnchor): MapPoint {
  const a = outline[anchor.segment]!, b = outline[(anchor.segment + 1) % outline.length]!
  return { x: a.x + (b.x - a.x) * anchor.t, y: a.y + (b.y - a.y) * anchor.t }
}
export function nearestShore(outline: MapPoint[], point: MapPoint): ShoreAnchor {
  let best = { segment: 0, t: 0 }, distance = Infinity
  outline.forEach((a, segment) => {
    const b = outline[(segment + 1) % outline.length]!, dx = b.x-a.x, dy = b.y-a.y
    const t = Math.max(0, Math.min(1, ((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy || 1)))
    const d = (point.x-a.x-dx*t)**2 + (point.y-a.y-dy*t)**2
    if (d < distance) { distance = d; best = { segment, t } }
  })
  return best
}
export function validMapOutline(value: unknown): value is MapPoint[] {
  if (!Array.isArray(value) || value.length < 3 || value.length > 128 || value.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0.02 || p.x > 0.98 || p.y < 0.02 || p.y > 0.98)) return false
  const points = value as MapPoint[], cross = (a: MapPoint,b: MapPoint,c: MapPoint) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
  let area = 0
  for (let i=0;i<points.length;i++) {
    const a=points[i]!, b=points[(i+1)%points.length]!
    if (Math.hypot(a.x-b.x,a.y-b.y)<0.005) return false
    area += a.x*b.y-b.x*a.y
    for (let j=i+1;j<points.length;j++) {
      if (j===i+1 || i===0 && j===points.length-1) continue
      const c=points[j]!,d=points[(j+1)%points.length]!
      if (Math.max(a.x,b.x)+1e-9 < Math.min(c.x,d.x) || Math.max(c.x,d.x)+1e-9 < Math.min(a.x,b.x) || Math.max(a.y,b.y)+1e-9 < Math.min(c.y,d.y) || Math.max(c.y,d.y)+1e-9 < Math.min(a.y,b.y)) continue
      if (cross(a,b,c)*cross(a,b,d)<=1e-12 && cross(c,d,a)*cross(c,d,b)<=1e-12) return false
    }
  }
  return Math.abs(area)/2 >= 0.015
}
function validateShoreAnchor(value: unknown, outline: MapPoint[]): asserts value is ShoreAnchor {
  const a = value as ShoreAnchor | undefined
  if (!a || !Number.isInteger(a.segment) || a.segment<0 || a.segment>=outline.length || !Number.isFinite(a.t) || a.t<0 || a.t>1) throw new Error('岸の位置が不正です。')
}
export function validateAreaMap(value: unknown): asserts value is AreaMap {
  const m = value as AreaMap | undefined
  const text = (v: unknown) => typeof v==='string' && !!v.trim() && v.length<=500
  const date = (v: unknown) => typeof v==='string' && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(v) && Number.isFinite(Date.parse(v))
  if (!m || !text(m.id) || !text(m.facilityId) || !text(m.zoneId) || !text(m.name) || !['pond','river'].includes(m.waterType) ||
    !new RegExp(m.waterType==='pond' ? '^P0[1-8]$' : '^R0[1-5]$').test(m.templateId) || !validMapOutline(m.outline) ||
    !Number.isSafeInteger(m.revision) || m.revision<1 || !date(m.createdAt) || !date(m.updatedAt) || m.updatedAt<m.createdAt ||
    m.deletedAt!==undefined && !date(m.deletedAt) || !Array.isArray(m.features) || m.features.length>100) throw new Error('マップの形状・名称・版情報が不正です。')
  if (m.northAngle!==undefined && (!Number.isInteger(m.northAngle) || m.northAngle<0 || m.northAngle>359)) throw new Error('北方向は0〜359度の整数で設定してください。')
  const ids = new Set<string>()
  for (const feature of m.features) {
    if (!feature || !text(feature.id) || ids.has(feature.id) || !['inlet','outlet'].includes(feature.type) ||
      feature.label!==undefined && typeof feature.label!=='string' || feature.memo!==undefined && typeof feature.memo!=='string') throw new Error('特徴物の情報が不正です。')
    ids.add(feature.id); validateShoreAnchor(feature.anchor,m.outline)
  }
}
export function validateFishingPosition(value: unknown): asserts value is FishingPosition {
  const p = value as FishingPosition | undefined
  if (!p) throw new Error('釣り座を指定してください。')
  validateAreaMap(p.snapshot)
  validateShoreAnchor(p.anchor,p.snapshot.outline)
  const expected=shorePoint(p.snapshot.outline,p.anchor)
  if (p.mapId!==p.snapshot.id || !p.position || !Number.isFinite(p.position.x) || !Number.isFinite(p.position.y) || Math.hypot(p.position.x-expected.x,p.position.y-expected.y)>1e-7 ||
    p.castDirection!==undefined && (!Number.isFinite(p.castDirection) || p.castDirection<0 || p.castDirection>=360)) throw new Error('釣り座の座標・方向が不正です。')
}

// RC25: UTC milliseconds for joins with catches.caughtAt / tripEvents.occurredAt.
export interface TripWeatherLocation {
  tripId: number
  latitude: number
  longitude: number
  locationSource: 'manual'
  coordinateSystem: 'WGS84'
  facilityId?: string
  facilityName: string
  updatedAt: string
}
export const weatherFields = ['temperatureC', 'precipitationMm', 'windSpeedMs', 'relativeHumidityPct', 'surfacePressureHpa', 'weatherCode'] as const
export const weatherUnits = { temperatureC: '°C', precipitationMm: 'mm', windSpeedMs: 'm/s', relativeHumidityPct: '%', surfacePressureHpa: 'hPa', weatherCode: 'wmo code' } as const
export interface TripWeatherHour {
  tripId: number
  timestamp: number
  temperatureC: number | null
  precipitationMm: number | null
  windSpeedMs: number | null
  relativeHumidityPct: number | null
  surfacePressureHpa: number | null
  weatherCode: number | null
  requestId: number
  fetchedAt: string
}
export interface TripWeatherRequest {
  id?: number
  tripId: number
  status: 'pending' | 'complete' | 'partial' | 'unavailable' | 'error' | 'superseded'
  createdAt: string
  fetchedAt?: string
  apiName: 'Open-Meteo Historical Weather API'
  endpoint: 'https://archive-api.open-meteo.com/v1/archive'
  license: 'CC BY 4.0'
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/'
  attribution: 'Weather data by Open-Meteo.com'
  sourceUrl: 'https://open-meteo.com/'
  units: typeof weatherUnits
  model: 'best_match'
  startDayJst: string
  endDayJst: string
  tripStartedAt: string
  tripEndedAt?: string
  location: TripWeatherLocation
  response?: { latitude: number; longitude: number; elevation: number | null; timezone: string; timezoneAbbreviation: string; utcOffsetSeconds: number }
  missingHours?: number
  missingValues?: number
  message?: string
}
export const weatherTableNames = ['tripWeatherLocations', 'tripWeatherHours', 'tripWeatherRequests'] as const
export function jstDay(value: Date | number): string {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) throw new Error('釣行日時が不正です。')
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}
export function weatherTripRange(trip: FishingTrip) {
  const start = new Date(trip.startedAt), end = new Date(trip.endedAt ?? trip.startedAt)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) throw new Error('釣行の開始・終了日時を確認してください。')
  return { startDayJst: jstDay(start), endDayJst: jstDay(end) }
}
function weatherObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('気象データの形式が不正です。')
  return value as Record<string, unknown>
}
function weatherId(value: unknown) {
  if (!Number.isSafeInteger(value) || (value as number) <= 0) throw new Error('気象データのIDが不正です。')
}
function utcString(value: unknown) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) throw new Error('気象データのUTC日時が不正です。')
}
export function validateWeatherCoordinates(latitude: unknown, longitude: unknown) {
  if (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new Error('緯度は-90〜90、経度は-180〜180の数値を入力してください。')
}
export function validateWeatherLocation(value: unknown): asserts value is TripWeatherLocation {
  const row = weatherObject(value); weatherId(row.tripId); validateWeatherCoordinates(row.latitude, row.longitude); utcString(row.updatedAt)
  if (row.locationSource !== 'manual' || row.coordinateSystem !== 'WGS84' || typeof row.facilityName !== 'string' ||
      (row.facilityId !== undefined && typeof row.facilityId !== 'string')) throw new Error('気象地点の設定方法・施設情報が不正です。')
}
export function validateWeatherHour(value: unknown): asserts value is TripWeatherHour {
  const row = weatherObject(value); weatherId(row.tripId); weatherId(row.requestId); utcString(row.fetchedAt)
  if (!Number.isSafeInteger(row.timestamp) || (row.timestamp as number) % 3600000 !== 0 || !Number.isFinite(new Date(row.timestamp as number).getTime())) throw new Error('気象時刻が不正です。')
  for (const field of weatherFields) {
    const n = row[field]
    if (n !== null && (typeof n !== 'number' || !Number.isFinite(n))) throw new Error(`気象値 ${field} が不正です。`)
    if (n === null) continue
    if ((field === 'precipitationMm' || field === 'windSpeedMs' || field === 'surfacePressureHpa') && (n as number) < 0) throw new Error('気象値の範囲が不正です。')
    if (field === 'relativeHumidityPct' && ((n as number) < 0 || (n as number) > 100)) throw new Error('湿度の範囲が不正です。')
    if (field === 'weatherCode' && (!Number.isInteger(n) || ![0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99].includes(n as number))) throw new Error('天気コードが不正です。')
  }
}
export function validateWeatherRequest(value: unknown): asserts value is TripWeatherRequest {
  const row = weatherObject(value); weatherId(row.id); weatherId(row.tripId); utcString(row.createdAt); validateWeatherLocation(row.location)
  if (row.location.tripId !== row.tripId || row.apiName !== 'Open-Meteo Historical Weather API' || row.endpoint !== 'https://archive-api.open-meteo.com/v1/archive' ||
      row.license !== 'CC BY 4.0' || row.licenseUrl !== 'https://creativecommons.org/licenses/by/4.0/' || row.sourceUrl !== 'https://open-meteo.com/' ||
      row.attribution !== 'Weather data by Open-Meteo.com' || row.model !== 'best_match' || !['pending','complete','partial','unavailable','error','superseded'].includes(row.status as string)) throw new Error('気象取得の出典・状態が不正です。')
  const units = weatherObject(row.units)
  if (weatherFields.some(f => units[f] !== weatherUnits[f])) throw new Error('保存気象データの単位が不正です。')
  utcString(row.tripStartedAt); if (row.tripEndedAt !== undefined) utcString(row.tripEndedAt)
  for (const field of ['startDayJst','endDayJst']) {
    const s = row[field]
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || !Number.isFinite(Date.parse(s)) || new Date(s).toISOString().slice(0,10) !== s) throw new Error('気象対象日が不正です。')
  }
  if ((row.startDayJst as string) > (row.endDayJst as string)) throw new Error('気象対象期間が不正です。')
  const range = weatherTripRange({ startedAt: new Date(row.tripStartedAt as string), endedAt: row.tripEndedAt ? new Date(row.tripEndedAt as string) : undefined } as FishingTrip)
  if (range.startDayJst !== row.startDayJst || range.endDayJst !== row.endDayJst) throw new Error('気象取得の対象日と開始・終了日時が一致しません。')
  if (row.fetchedAt !== undefined) utcString(row.fetchedAt)
  if (row.message !== undefined && (typeof row.message !== 'string' || row.message.length > 1000)) throw new Error('気象取得メッセージが不正です。')
  if (row.response !== undefined) {
    const response = weatherObject(row.response); validateWeatherCoordinates(response.latitude, response.longitude)
    if ((response.elevation !== null && (typeof response.elevation !== 'number' || !Number.isFinite(response.elevation))) || response.timezone !== 'Asia/Tokyo' || response.utcOffsetSeconds !== 32400 || typeof response.timezoneAbbreviation !== 'string') throw new Error('気象応答の地点・タイムゾーンが不正です。')
  }
  for (const field of ['missingHours','missingValues']) if (row[field] !== undefined && (!Number.isSafeInteger(row[field]) || (row[field] as number) < 0)) throw new Error('気象欠損情報が不正です。')
  const hours = (Date.parse(row.endDayJst as string) - Date.parse(row.startDayJst as string)) / 3600000 + 24
  if (hours > 366 * 24 || (row.missingHours !== undefined && (row.missingHours as number) > hours) ||
      (row.missingValues !== undefined && (row.missingValues as number) > hours * weatherFields.length)) throw new Error('気象期間・欠損情報の範囲が不正です。')
  if (row.status === 'complete' || row.status === 'partial') {
    if (!row.response || !row.fetchedAt || row.missingHours === undefined || row.missingValues === undefined) throw new Error('気象取得の成功情報が不足しています。')
    if (row.status === 'complete' && (row.missingHours !== 0 || row.missingValues !== 0)) throw new Error('欠損のある気象データを完全とは扱えません。')
    if (row.status === 'partial' && (!(row.missingValues as number) || row.missingValues === hours * weatherFields.length)) throw new Error('一部欠損の状態が不正です。')
  }
}

export type LostDistance = "offshore" | "near" | "landing"
export const catchActions = ['ただ巻き', 'ストップ＆ゴー', 'トゥイッチ', 'ジャーク', 'シェイク',
  'シミーフォール', 'シミーアップ', 'リフト＆フォール', 'ステイ', 'マジックジャーク', 'デジ巻き',
  'ボトムノック', 'ボトムバンプ', 'ボトムトレース', 'ドリフト', 'ダート', 'ボトムステイ', 'その他'] as const
export const actionLengthLabels = { short: '短い', normal: '普通', long: '長い' } as const
export type ActionLength = keyof typeof actionLengthLabels
/** Display fallback only: never persist a default into a legacy record. */
export function actionLengthLabel(value?: ActionLength) { return actionLengthLabels[value ?? 'normal'] }
export function validateCatchAction(row: Record<string, unknown>) {
  if (row.action !== undefined && typeof row.action !== 'string') throw new Error('アクションは文字列で指定してください。')
  if (row.actionLength !== undefined && (typeof row.actionLength !== 'string' || !Object.hasOwn(actionLengthLabels, row.actionLength))) {
    throw new Error('アクションの長さは短い・普通・長いから選択してください。')
  }
}
export const lostDistanceLabels = { offshore: "沖", near: "手前", landing: "キャッチ直前" } as const
export function isCatch(row: { resultType?: string }) { return row.resultType !== "lost" }
export function countResults(rows: CatchRecord[]) {
  return { catches: rows.filter(isCatch).length, lost: rows.filter(row => !isCatch(row)).length,
    distances: Object.fromEntries(Object.keys(lostDistanceLabels).map(key => [key, rows.filter(row => row.resultType === "lost" && row.lostDistance === key).length])) }
}
export function validateCatchResult(row: Record<string, unknown>) {
  if (row.resultType !== undefined && row.resultType !== "catch" && row.resultType !== "lost") throw new Error("結果区分が不正です。")
  if (row.resultType === "lost") {
    if (!["offshore", "near", "landing"].includes(row.lostDistance as string)) throw new Error("バラシの距離を選択してください。")
  } else if (row.lostDistance !== undefined) throw new Error("キャッチにはバラシ距離を保存できません。")
}

export interface CatchRecord {
  weatherObservation?: WeatherObservation
  /** Value copy at recording time; never refreshed from the dictionary automatically. */
  visualColorSnapshot?: VisualColorSnapshot
  resultType?: "catch" | "lost"
  lostDistance?: LostDistance
  id?: number
  tripId: number
  caughtAt: Date

  lureId?: number
  lureVariantId?: number
  tackleSetId?: number
  tackleSnapshot?: TackleSnapshot

  lureName?: string
  lureColor?: string

  rangeLevel?: string
  retrieveSpeed?: string
  action?: string
  actionLength?: ActionLength

  fishSpecies?: string
  fishSpeciesId?: string
  fishSpeciesGroup?: FishGroup
  fishSizeCm?: number
  memo?: string
  facilityId?: string
  zoneId?: string
  locationSnapshot?: { facilityName: string; zoneName?: string }
}

/*
 * ルアーメーカー
 *
 * 例：
 * Lucky Craft
 * TIMON
 * RODIO CRAFT
 */
export interface LureManufacturer {
  id?: number
  name: string
}

/*
 * ルアーシリーズ
 *
 * 例：
 * WAH
 * パニクラ
 * MOCA
 */
export interface LureSeries {
  id?: number
  manufacturerId: number
  name: string
}

/*
 * 具体的なルアーモデル
 *
 * 例：
 * WAH 40F
 * パニクラ MR
 */
export type LureCategory = 'スプーン' | 'クランク' | 'ミノー' | 'トップ' | 'バイブレーション' | 'その他'

export interface LureModel {
  id?: number
  seriesId: number
  name: string

  lengthMm?: number
  weightG?: number
  category?: LureCategory
  actionType?: 'F' | 'SS' | 'SSS' | 'S' | 'XS'
}

/*
 * モデル × カラー
 *
 * 例：
 * WAH 40F × クロまんじゅう
 */
export interface LureVariant {
  id?: number
  modelId: number
  colorName: string
  catalogEvidence?: {
    revision: 'RC19' | 'RC20' | 'RC21' | 'RC22' | 'RC28' | 'RC30' | 'RC31' | 'RC33' | 'RC37' | 'RC38' | 'RC45' | 'RC53' | 'RC54' | 'RC55' | 'RC56'; colorClass: string; sourceTier: string
    manufacturerUrl: string; retailerUrl: string; jan: string; originalName: string
    colorCode?: string; weightG?: number; lengthMm?: number; buoyancy?: string; rattle?: string; productUrl?: string
    verified?: boolean; checkedAt?: string; verificationStatus?: string
  }
}

// RC32 Phase 1: fixed IDs are independent of display order. No startup seeding.
export const visualPalette = [
  ['white', 'ホワイト', '#FFFFFF'], ['ivory', 'アイボリー', '#FFFFF0'],
  ['cream', 'クリーム', '#FFF2CC'], ['beige', 'ベージュ', '#D9C3A5'],
  ['light-gray', 'ライトグレー', '#D3D3D3'], ['gray', 'グレー', '#808080'],
  ['dark-gray', 'ダークグレー', '#404040'], ['black', 'ブラック', '#101010'],
  ['silver', 'シルバー', '#C0C0C0'], ['gold', 'ゴールド', '#D4AF37'],
  ['copper', 'カッパー', '#B87333'], ['bronze', 'ブロンズ', '#CD7F32'],
  ['lemon', 'レモン', '#FFF44F'], ['yellow', 'イエロー', '#FFD700'],
  ['mustard', 'マスタード', '#C5A028'], ['chartreuse', 'チャート', '#C8FF00'],
  ['lime', 'ライム', '#80FF00'], ['light-green', 'ライトグリーン', '#90EE90'],
  ['green', 'グリーン', '#008000'], ['dark-green', 'ダークグリーン', '#006400'],
  ['olive', 'オリーブ', '#808000'], ['khaki', 'カーキ', '#8A865D'],
  ['mint', 'ミント', '#98FFCC'], ['teal', 'ティール', '#008080'],
  ['cyan', 'シアン', '#00FFFF'], ['sky-blue', 'スカイブルー', '#87CEEB'],
  ['blue', 'ブルー', '#0066FF'], ['dark-blue', 'ダークブルー', '#003399'],
  ['navy', 'ネイビー', '#000080'], ['lavender', 'ラベンダー', '#B8A0D8'],
  ['purple', 'パープル', '#800080'], ['violet', 'バイオレット', '#8F00FF'],
  ['magenta', 'マゼンタ', '#FF00FF'], ['light-pink', 'ライトピンク', '#FFB6C1'],
  ['pink', 'ピンク', '#FF69B4'], ['hot-pink', 'ホットピンク', '#FF1493'],
  ['salmon', 'サーモン', '#FA8072'], ['coral', 'コーラル', '#FF7F50'],
  ['orange', 'オレンジ', '#FF8800'], ['dark-orange', 'ダークオレンジ', '#E65C00'],
  ['red', 'レッド', '#FF0000'], ['dark-red', 'ダークレッド', '#8B0000'],
  ['wine', 'ワイン', '#722F37'], ['peach', 'ピーチ', '#FFDAB9'],
  ['tan', 'タン', '#D2B48C'], ['brown', 'ブラウン', '#8B4513'],
  ['dark-brown', 'ダークブラウン', '#4B2E20'], ['ochre', 'オーカー', '#CC7722'],
] as const
export const visualAttributes = [
  ['metallic', 'メタリック'], ['pearl', 'パール'], ['glitter', 'ラメ'],
  ['hologram', 'ホログラム'], ['glow', 'グロー'], ['uv', 'UV反応'],
  ['fluorescent', '蛍光'], ['transparent', '透明'], ['translucent', '半透明'],
  ['matte', 'マット'], ['gloss', '光沢'], ['iridescent', '偏光'],
] as const
export type VisualColorId = typeof visualPalette[number][0]
export type VisualAttributeId = typeof visualAttributes[number][0]
export const visualPatterns = [['single', '単色'], ['two-tone', 'ツートン'], ['gradient', 'グラデーション'], ['spots', '斑点'], ['marble', 'マーブル']] as const
export type VisualPattern = typeof visualPatterns[number][0]
export interface VisualRegion { colors: VisualColorId[]; attributes: VisualAttributeId[]; pattern?: VisualPattern }
type Regions<K extends string> = Partial<Record<K, VisualRegion>>
export type VisualAppearance = { version: 1; paletteVersion: 1 } & (
  | { layout: 'spoon'; regions: Regions<'front' | 'back'> }
  | { layout: 'body'; regions: Regions<'dorsal' | 'side' | 'belly'> }
  | { layout: 'generic'; regions: Regions<'whole'> }
)
export interface VisualModelIdentity { manufacturer: string; series: string; model: string }
export interface VisualIdentity extends VisualModelIdentity { color: { kind: 'code' | 'name'; value: string } }
export interface VisualState {
  origin: 'user' | 'photo' | 'name'
  userEdited: boolean
  confirmed: boolean
  revision: number
  updatedAt: string
  evidence?: { sourceUrl?: string; imageHash?: string; estimatorVersion?: string; confidence?: number; inputName?: string; basis?: string[] }
}
export interface LureVisualProfile extends VisualState {
  id: string
  /** Absent after legacy restore: identity remains, but no unsafe local reference. */
  variantId?: number
  identity: VisualIdentity
  naturalKey: string
  appearance: VisualAppearance
}
export interface TemporaryLureColor extends VisualState {
  id: string
  name?: string
  modelId?: number
  modelIdentity?: VisualModelIdentity
  linkedVariantId?: number
  linkedIdentity?: VisualIdentity
  appearance: VisualAppearance
}
export interface VisualColorSnapshot {
  version: 1
  appearance: VisualAppearance
  /** Resolved rendering values preserve historical appearance after palette changes. */
  colorValues: Partial<Record<VisualColorId, string>>
  origin: VisualState['origin']
  confirmed: boolean
}
export const visualTableNames = ['lureVisualProfiles', 'temporaryLureColors'] as const

function visualObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('配色: オブジェクトが必要です。')
  return value as Record<string, unknown>
}
function visualText(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('配色: 空でない文字列が必要です。')
  return value
}
const identityPart = (s: string) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase()
export function visualModelKey(value: VisualModelIdentity): string {
  const row = visualObject(value)
  return JSON.stringify(['manufacturer', 'series', 'model'].map(k => identityPart(visualText(row[k]))))
}
export function visualNaturalKey(value: VisualIdentity): string {
  visualModelKey(value)
  const color = visualObject(value.color)
  if (color.kind !== 'code' && color.kind !== 'name') throw new Error('配色: カラー識別種別が不正です。')
  const text = identityPart(visualText(color.value))
  return JSON.stringify([visualModelKey(value), color.kind, color.kind === 'code' ? text.replace(/[-‐‑–—−]/g, '') : text])
}
export function visualIdentityForVariant(variant: LureVariant, model: LureModel, series: LureSeries, manufacturer: LureManufacturer): VisualIdentity {
  if (variant.modelId !== model.id || model.seriesId !== series.id || series.manufacturerId !== manufacturer.id) throw new Error('配色: 親参照が一致しません。')
  // A plain English word (All, Ghost, Light...) is a name, not an implicit code.
  // Explicit evidence may still carry a legitimate alphabetic manufacturer code.
  const code = variant.catalogEvidence?.colorCode || variant.colorName.normalize('NFKC').match(/^([A-Za-z]+-?[A-Za-z0-9]*\d[A-Za-z0-9-]*)\s+/)?.[1]
  return { manufacturer: manufacturer.name, series: series.name, model: model.name,
    color: { kind: code ? 'code' : 'name', value: code || variant.catalogEvidence?.originalName || variant.colorName } }
}
export function validateVisualAppearance(value: unknown): asserts value is VisualAppearance {
  const row = visualObject(value)
  const layouts: Record<string, string[]> = { spoon: ['front', 'back'], body: ['dorsal', 'side', 'belly'], generic: ['whole'] }
  if (row.version !== 1 || row.paletteVersion !== 1 || typeof row.layout !== 'string' || !Object.hasOwn(layouts, row.layout)) throw new Error('配色: 形式・辞書版・部位構成が不正です。')
  const regions = visualObject(row.regions)
  for (const [name, value] of Object.entries(regions)) {
    if (!layouts[row.layout]!.includes(name)) throw new Error('配色: 未対応の部位です。')
    const region = visualObject(value)
    // Optional for Phase 1 compatibility. Never backfill old records.
    if (region.pattern !== undefined && !visualPatterns.some(p => p[0] === region.pattern)) throw new Error('配色: 模様が不正です。')
    for (const [field, allowed] of [['colors', visualPalette.map(c => c[0])], ['attributes', visualAttributes.map(a => a[0])]] as const) {
      const values = region[field]
      if (!Array.isArray(values) || new Set(values).size !== values.length || values.some(v => !(allowed as readonly unknown[]).includes(v))) throw new Error('配色: 色・属性が不正または重複しています。')
    }
  }
}
export function validateVisualSnapshot(value: unknown): asserts value is VisualColorSnapshot {
  const row = visualObject(value)
  validateVisualAppearance(row.appearance)
  if (row.version !== 1 || !['user', 'photo', 'name'].includes(row.origin as string) || typeof row.confirmed !== 'boolean') throw new Error('配色: スナップショットの状態が不正です。')
  const values = visualObject(row.colorValues)
  const used = new Set(Object.values(row.appearance.regions).flatMap(r => r!.colors))
  if (Object.keys(values).length !== used.size || [...used].some(id => typeof values[id] !== 'string' || !/^#[0-9a-f]{6}$/i.test(values[id] as string))) throw new Error('配色: スナップショットの描画値が不足または不正です。')
}
export function validateVisualRecord(table: typeof visualTableNames[number], value: unknown): void {
  const row = visualObject(value)
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visualText(row.id))) throw new Error('配色: UUIDが必要です。')
  validateVisualAppearance(row.appearance)
  if (!['user', 'photo', 'name'].includes(row.origin as string) || typeof row.userEdited !== 'boolean' || typeof row.confirmed !== 'boolean' ||
      !Number.isSafeInteger(row.revision) || (row.revision as number) <= 0 || typeof row.updatedAt !== 'string' || !Number.isFinite(Date.parse(row.updatedAt)) || new Date(row.updatedAt).toISOString() !== row.updatedAt) throw new Error('配色: 編集状態・版・日時が不正です。')
  if (row.origin === 'user' && row.userEdited !== true) throw new Error('配色: ユーザー配色には編集保護が必要です。')
  if (row.evidence !== undefined) {
    const evidence = visualObject(row.evidence)
    for (const field of ['sourceUrl', 'imageHash', 'estimatorVersion', 'inputName']) if (evidence[field] !== undefined) visualText(evidence[field])
    if (evidence.basis !== undefined && (!Array.isArray(evidence.basis) || evidence.basis.some(v => typeof v !== 'string' || !v.trim()))) throw new Error('配色: 推定根拠が不正です。')
    if (evidence.sourceUrl !== undefined && !/^https?:\/\//.test(evidence.sourceUrl as string)) throw new Error('配色: 出典URLが不正です。')
    if (evidence.confidence !== undefined && (typeof evidence.confidence !== 'number' || !Number.isFinite(evidence.confidence) || evidence.confidence < 0 || evidence.confidence > 1)) throw new Error('配色: 確信度が不正です。')
  }
  for (const field of ['variantId', 'modelId', 'linkedVariantId']) if (row[field] !== undefined && (!Number.isSafeInteger(row[field]) || (row[field] as number) <= 0)) throw new Error('配色: 参照IDが不正です。')
  if (table === 'lureVisualProfiles') {
    if (row.naturalKey !== visualNaturalKey(row.identity as VisualIdentity)) throw new Error('配色: 自然キーが一致しません。')
  } else {
    if (row.name !== undefined) visualText(row.name)
    if (row.modelIdentity !== undefined) visualModelKey(row.modelIdentity as VisualModelIdentity)
    if (row.linkedIdentity !== undefined) visualNaturalKey(row.linkedIdentity as VisualIdentity)
    if (row.modelId !== undefined && row.modelIdentity === undefined || row.linkedVariantId !== undefined && row.linkedIdentity === undefined) throw new Error('配色: 参照には自然キーが必要です。')
  }
}

/** Validate identities against a catalog snapshot, without opening a database. */
export function validateVisualReferences(profiles: LureVisualProfile[], temporary: TemporaryLureColor[], catalog: {
  lureManufacturers: LureManufacturer[]; lureSeries: LureSeries[]; lureModels: LureModel[]; lureVariants: LureVariant[]
}): void {
  const manufacturers = new Map(catalog.lureManufacturers.map(r => [r.id, r]))
  const series = new Map(catalog.lureSeries.map(r => [r.id, r]))
  const models = new Map(catalog.lureModels.map(r => [r.id, r]))
  const variants = new Map(catalog.lureVariants.map(r => [r.id, r]))
  const modelIdentity = (id: number): VisualModelIdentity => {
    const m = models.get(id), s = m && series.get(m.seriesId), maker = s && manufacturers.get(s.manufacturerId)
    if (!m || !s || !maker) throw new Error('配色: モデル参照先がありません。')
    return { manufacturer: maker.name, series: s.name, model: m.name }
  }
  const check = (id: number, identity: VisualIdentity) => {
    const v = variants.get(id)
    if (!v) throw new Error('配色: カラー参照先がありません。')
    const color = identity.color.kind === 'code' ? v.catalogEvidence?.colorCode || v.colorName.normalize('NFKC').match(/^([A-Za-z]+-?[A-Za-z0-9]+)\s+/)?.[1] : v.catalogEvidence?.originalName || v.colorName
    if (!color || visualNaturalKey({ ...modelIdentity(v.modelId), color: { kind: identity.color.kind, value: color } }) !== visualNaturalKey(identity)) throw new Error('配色: 参照IDと自然キーが一致しません。')
  }
  for (const p of profiles) if (p.variantId !== undefined) check(p.variantId, p.identity)
  for (const t of temporary) {
    if (t.modelId !== undefined && visualModelKey(modelIdentity(t.modelId)) !== visualModelKey(t.modelIdentity!)) throw new Error('配色: モデルIDと自然キーが一致しません。')
    if (t.linkedVariantId !== undefined) {
      check(t.linkedVariantId, t.linkedIdentity!)
      if (t.modelId !== undefined && variants.get(t.linkedVariantId)!.modelId !== t.modelId) throw new Error('配色: 仮カラーのモデルと公式カラーが一致しません。')
    }
  }
}

/*
 * 自分が所有しているルアー
 *
 * 同じカラーを2個持っていても
 * それぞれ登録できるようにする。
 */
export type OwnershipStatus = 'owned' | 'unverified' | 'placeholder'

export interface MyLure {
  id?: number
  variantId: number

  nickname?: string
  memo?: string
  active: boolean
  ownershipStatus?: OwnershipStatus
}

export function ownershipStatus(lure: MyLure): OwnershipStatus {
  return lure.ownershipStatus ?? 'unverified'
}

export function isUsableOwnedLure(lure: MyLure): boolean {
  return lure.active === true && ownershipStatus(lure) === 'owned'
}

export const fishGroups = ['ニジマス', 'ブランドマス', 'イロモノ', '川魚', 'バス'] as const
export type FishGroup = typeof fishGroups[number]
export interface FishSpecies {
  fish_id: string
  group: FishGroup
  display_name: string
  aliases: string
  region: string
  lineage_or_type: string
  source_status: string
  notes: string
  source_url: string
  active: boolean
  origin: 'reviewed' | 'user'
  userEdited?: boolean
}
export function validateFishSpecies(value: unknown): asserts value is FishSpecies {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('魚種マスターの形式が不正です。')
  const row = value as Record<string, unknown>
  for (const field of ['fish_id', 'display_name', 'group', 'aliases', 'region', 'lineage_or_type', 'source_status', 'notes', 'source_url']) {
    if (typeof row[field] !== 'string' || (['fish_id', 'display_name'].includes(field) && !(row[field] as string).trim())) throw new Error(`魚種.${field}: 文字列が必要です。`)
  }
  if (!fishGroups.includes(row.group as FishGroup)) throw new Error('魚種の分類が不正です。')
  if (typeof row.active !== 'boolean' || !['reviewed', 'user'].includes(row.origin as string) ||
      (row.userEdited !== undefined && typeof row.userEdited !== 'boolean')) throw new Error('魚種の登録状態が不正です。')
  if (row.source_url !== '' && !(row.source_url as string).split(/\s+/).every(url => /^https?:\/\//.test(url))) throw new Error('出典URLはhttp/httpsで入力してください。')
}

export function validateFishCatch(row: Record<string, unknown>, ids?: Set<string>) {
  if (row.fishSizeCm !== undefined && (typeof row.fishSizeCm !== 'number' || !Number.isFinite(row.fishSizeCm) || row.fishSizeCm <= 0)) throw new Error('全長は0より大きい数値（cm）を入力してください。')
  if (row.fishSpeciesId !== undefined) {
    if (typeof row.fishSpeciesId !== 'string' || !row.fishSpeciesId.trim() || (ids && !ids.has(row.fishSpeciesId))) throw new Error('魚種の参照IDが不正です。')
    if (typeof row.fishSpecies !== 'string' || !row.fishSpecies.trim() || !fishGroups.includes(row.fishSpeciesGroup as FishGroup)) throw new Error('魚種の表示名・分類スナップショットが不正です。')
  } else if (row.fishSpeciesGroup !== undefined) throw new Error('魚種分類にはマスター参照が必要です。')
}

export interface Rod {
  id?: number
  manufacturer: string
  modelName: string
  modelCode?: string
  length?: string
  power?: string
  memo?: string
  active: boolean
  initialKey?: string
}

export interface Reel {
  id?: number
  manufacturer: string
  modelName: string
  size?: string
  year?: number
  gearRatio?: string
  mainLineId?: number
  memo?: string
  active: boolean
  initialKey?: string
}

export const lineMaterials = ['ナイロン', 'フロロ', 'PE', 'エステル', 'その他'] as const
export interface TackleLine {
  id?: number
  manufacturer?: string
  productName?: string
  material: typeof lineMaterials[number]
  strengthLb?: number
  sizeGo?: number
  memo?: string
  active: boolean
  initialKey?: string
}

export interface TackleSet {
  id?: number
  name: string
  rodId: number
  reelId: number
  leaderLineId?: number
  memo?: string
  active: boolean
}

// 保存時の構成を値としてコピー。後日のマスター編集・巻き替えでは更新しない。
export interface TackleSnapshot {
  version: 1
  setId: number
  setName: string
  rod: Rod & { id: number }
  reel: Reel & { id: number }
  mainLine?: TackleLine & { id: number }
  leader?: TackleLine & { id: number }
}

export const tackleTableNames = ['rods', 'reels', 'lines', 'tackleSets'] as const
export type TackleTable = typeof tackleTableNames[number]

/** フォーム保存・バックアップ・スナップショットで共用する構造検証。 */
export function validateTackleRecord(table: TackleTable, value: unknown): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${table}: オブジェクトが必要です。`)
  const row = value as Record<string, unknown>
  const required = table === 'rods' || table === 'reels' ? ['manufacturer', 'modelName']
    : table === 'lines' ? ['material'] : ['name']
  for (const field of required) {
    if (typeof row[field] !== 'string' || !(row[field] as string).trim()) throw new Error(`${table}.${field}: 入力が必要です。`)
  }
  for (const field of ['manufacturer', 'modelName', 'modelCode', 'length', 'power', 'memo', 'size', 'gearRatio', 'productName', 'initialKey']) {
    if (row[field] !== undefined && typeof row[field] !== 'string') throw new Error(`${table}.${field}: 文字列が必要です。`)
  }
  if (typeof row.active !== 'boolean') throw new Error(`${table}.active: 使用状態が不正です。`)
  for (const field of ['rodId', 'reelId', 'mainLineId', 'leaderLineId']) {
    if (row[field] !== undefined && (typeof row[field] !== 'number' || !Number.isSafeInteger(row[field]) || (row[field] as number) <= 0)) {
      throw new Error(`${table}.${field}: 正の整数IDが必要です。`)
    }
  }
  if (table === 'tackleSets' && (row.rodId === undefined || row.reelId === undefined)) throw new Error('ロッドとリールを選択してください。')
  if (table === 'lines' && !lineMaterials.includes(row.material as TackleLine['material'])) throw new Error('ライン素材が不正です。')
  for (const field of ['strengthLb', 'sizeGo']) {
    if (row[field] !== undefined && (typeof row[field] !== 'number' || !Number.isFinite(row[field]) || (row[field] as number) <= 0)) throw new Error(`${field}: 正の数を入力してください。`)
  }
  if (row.year !== undefined && (typeof row.year !== 'number' || !Number.isSafeInteger(row.year) || row.year <= 0)) throw new Error('年式が不正です。')
}

export const lureMasterHistoryCountTables = ['lureManufacturers', 'lureSeries', 'lureModels', 'lureVariants', 'myLures', 'lureVisualProfiles'] as const
export type LureMasterHistoryCounts = Record<typeof lureMasterHistoryCountTables[number], { added: number; retained: number; held: number }>
export type LureMasterImportStatus = 'running' | 'succeeded' | 'succeeded_with_holds' | 'no_changes' | 'failed' | 'interrupted'
interface LureMasterHistoryBase {
  id: string; contextId: string; sequence: number; startedAt: string; completedAt?: string
}
export interface LureMasterImportRecord extends LureMasterHistoryBase {
  kind: 'import'; status: LureMasterImportStatus
  masterVersion: string; manifestHash: string; matchingVersion: number
  options: { includePurchases: boolean }; counts: LureMasterHistoryCounts
  /** Only this protocol's runs may be recovered while holding its browser-wide Web Lock. */
  executionProtocol?: 'rc34-web-lock-v1'
  details?: { naturalKey: string; reason: string }[]
  error?: { code: string; message: string }
}
export interface LureMasterRestoreRecord extends LureMasterHistoryBase {
  kind: 'restore'; status: 'succeeded'; completedAt: string
  sourceBackupVersion: number; sourceExportedAt: string; previousContextId?: string
}
export type LureMasterHistoryRecord = LureMasterImportRecord | LureMasterRestoreRecord
export function emptyLureMasterHistoryCounts(): LureMasterHistoryCounts {
  return Object.fromEntries(lureMasterHistoryCountTables.map(name => [name, { added: 0, retained: 0, held: 0 }])) as LureMasterHistoryCounts
}
const historyUuid = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
function historyObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) throw new Error('更新履歴: オブジェクトが必要です')
  return value as Record<string, unknown>
}
function historyFields(row: Record<string, unknown>, allowed: readonly string[]) {
  if (Object.keys(row).some(key => !allowed.includes(key))) throw new Error('更新履歴: 未対応フィールドがあります')
}
function historyTime(value: unknown) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) throw new Error('更新履歴: UTC ISO日時が不正です')
}
function historyText(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 4000) throw new Error('更新履歴: 文字列が不正です')
}
/** Strict JSON-compatible records: no local lure/trip references, no invented legacy dates. */
export function validateLureMasterHistoryRecord(value: unknown): asserts value is LureMasterHistoryRecord {
  const row = historyObject(value)
  if (!historyUuid(row.id) || !historyUuid(row.contextId) || !Number.isSafeInteger(row.sequence) || (row.sequence as number) < 1) throw new Error('更新履歴: UUID・順序番号が不正です')
  historyTime(row.startedAt)
  if (row.completedAt !== undefined) {
    historyTime(row.completedAt)
    if ((row.completedAt as string) < (row.startedAt as string)) throw new Error('更新履歴: 完了日時が開始前です')
  }
  const base = ['id', 'kind', 'contextId', 'sequence', 'startedAt', 'completedAt', 'status']
  if (row.kind === 'restore') {
    historyFields(row, [...base, 'sourceBackupVersion', 'sourceExportedAt', 'previousContextId'])
    if (row.status !== 'succeeded' || row.completedAt === undefined || !Number.isInteger(row.sourceBackupVersion) ||
      (row.sourceBackupVersion as number) < 1 || (row.sourceBackupVersion as number) > 14 ||
      row.previousContextId !== undefined && !historyUuid(row.previousContextId)) throw new Error('更新履歴: 復元イベントが不正です')
    historyTime(row.sourceExportedAt)
    return
  }
  if (row.kind !== 'import') throw new Error('更新履歴: 種別が不正です')
  historyFields(row, [...base, 'masterVersion', 'manifestHash', 'matchingVersion', 'options', 'counts', 'details', 'error', 'executionProtocol'])
  if (row.executionProtocol !== undefined && row.executionProtocol !== 'rc34-web-lock-v1') throw new Error('更新履歴: 実行プロトコルが不正です')
  historyText(row.masterVersion)
  if (typeof row.manifestHash !== 'string' || !/^[0-9a-f]{64}$/.test(row.manifestHash) ||
    !Number.isSafeInteger(row.matchingVersion) || (row.matchingVersion as number) < 1) throw new Error('更新履歴: 内容ハッシュ・照合規則版が不正です')
  const options = historyObject(row.options); historyFields(options, ['includePurchases'])
  if (typeof options.includePurchases !== 'boolean') throw new Error('更新履歴: 所有オプションが不正です')
  const counts = historyObject(row.counts); historyFields(counts, lureMasterHistoryCountTables)
  let added = 0, held = 0
  for (const name of lureMasterHistoryCountTables) {
    const count = historyObject(counts[name]); historyFields(count, ['added', 'retained', 'held'])
    for (const field of ['added', 'retained', 'held']) if (!Number.isSafeInteger(count[field]) || (count[field] as number) < 0) throw new Error('更新履歴: 件数は非負の整数で指定してください')
    added += count.added as number; held += count.held as number
  }
  if (row.details !== undefined) {
    if (!Array.isArray(row.details)) throw new Error('更新履歴: 詳細は配列で指定してください')
    for (const item of row.details) {
      const detail = historyObject(item); historyFields(detail, ['naturalKey', 'reason'])
      historyText(detail.naturalKey); historyText(detail.reason)
    }
  }
  const statuses: LureMasterImportStatus[] = ['running', 'succeeded', 'succeeded_with_holds', 'no_changes', 'failed', 'interrupted']
  if (!statuses.includes(row.status as LureMasterImportStatus)) throw new Error('更新履歴: 状態が不正です')
  if ((row.status === 'running') !== (row.completedAt === undefined)) throw new Error('更新履歴: 状態と完了日時が一致しません')
  const unsuccessful = row.status === 'failed' || row.status === 'interrupted'
  if (unsuccessful) {
    const error = historyObject(row.error); historyFields(error, ['code', 'message']); historyText(error.code); historyText(error.message)
  } else if (row.error !== undefined) throw new Error('更新履歴: 成功・実行中にエラーは記録できません')
  if ((row.status === 'running' || unsuccessful || row.status === 'no_changes') && added !== 0 ||
    row.status === 'no_changes' && held !== 0 || row.status === 'succeeded' && (added === 0 || held !== 0) ||
    row.status === 'succeeded_with_holds' && held === 0) throw new Error('更新履歴: 状態と実件数が一致しません')
}
export function lureMasterHistoryValue(value: unknown): string {
  const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, x]) => [k, sorted(x)])) : v
  return JSON.stringify(sorted(value))
}
export function mergeLureMasterHistory(existing: readonly LureMasterHistoryRecord[], incoming: readonly LureMasterHistoryRecord[]) {
  const result = new Map<string, LureMasterHistoryRecord>()
  for (const rows of [existing, incoming]) {
    const seen = new Set<string>()
    for (const row of rows) {
      validateLureMasterHistoryRecord(row)
      if (seen.has(row.id)) throw new Error('更新履歴: 入力UUIDが重複しています')
      seen.add(row.id)
      const before = result.get(row.id)
      if (before && lureMasterHistoryValue(before) !== lureMasterHistoryValue(row)) throw new Error(`更新履歴: UUID ${row.id} の内容が競合しています`)
      result.set(row.id, structuredClone(row))
    }
  }
  return [...result.values()]
}
/** Sequence is a local event order, never evidence that any master version is currently applied. */
export function lureMasterHistoryHead(rows: readonly LureMasterHistoryRecord[]) {
  return [...rows].sort((a, b) => b.sequence - a.sequence || a.id.localeCompare(b.id))[0]
}
export function nextLureMasterHistorySequence(rows: readonly LureMasterHistoryRecord[]) {
  const sequence = (lureMasterHistoryHead(rows)?.sequence ?? 0) + 1
  if (!Number.isSafeInteger(sequence)) throw new Error('更新履歴: 順序番号の上限に達しました')
  return sequence
}

export const db = new Dexie('FishingLogDatabase') as Dexie & {
  tripExpenses: Table<TripExpense, TripExpenseKey>
  gearPurchaseEvents: Table<GearPurchaseEvent, string>
  budgetSettings: Table<BudgetSettings, number>
  historicalTrips: Table<HistoricalTrip, string>
  archivedReviews: Table<ArchivedReview, string>
  historyImportBatches: Table<HistoryImportBatch, string>
  sharedLureColors: Table<import('./lurePhotoTypes').SharedLureColor, string>
  lureColorPhotoLinks: Table<import('./lurePhotoTypes').LureColorPhotoLink, number>
  lureColorPhotos: Table<import('./lurePhotoTypes').LureColorPhoto, string>
  lurePhotoBlobs: Table<import('./lurePhotoTypes').LurePhotoBlob, string>
  trips: EntityTable<FishingTrip, 'id'>
  catches: EntityTable<CatchRecord, 'id'>
  tripEvents: EntityTable<TripEvent, 'id'>
  tripWeatherLocations: Table<TripWeatherLocation, number>
  tripWeatherHours: Table<TripWeatherHour, [number, number]>
  tripWeatherRequests: EntityTable<TripWeatherRequest, 'id'>

  lureManufacturers: EntityTable<LureManufacturer, 'id'>
  lureSeries: EntityTable<LureSeries, 'id'>
  lureModels: EntityTable<LureModel, 'id'>
  lureVariants: EntityTable<LureVariant, 'id'>
  myLures: EntityTable<MyLure, 'id'>
  rods: EntityTable<Rod, 'id'>
  reels: EntityTable<Reel, 'id'>
  lines: EntityTable<TackleLine, 'id'>
  tackleSets: EntityTable<TackleSet, 'id'>
  fishSpecies: EntityTable<FishSpecies, 'fish_id'>
  facilities: Table<FlatOfficialFacility | UserFacility, string>
  zones: Table<FlatOfficialZone | UserZone, string>
  areaMaps: Table<AreaMap, string>
  appMetadata: EntityTable<AppliedMaster & { key: 'facilityMaster' }, 'key'>
  lureVisualProfiles: Table<LureVisualProfile, string>
  temporaryLureColors: Table<TemporaryLureColor, string>
  lureMasterImportHistory: Table<LureMasterHistoryRecord, string>
}

/*
 * 最初のDB
 */
db.version(1).stores({
  trips: '++id, fishingDate, fishingAreaName',
  catches: '++id, tripId, caughtAt',
})

/*
 * fishingStyle / startedAt を追加
 */
db.version(2).stores({
  trips: '++id, fishingDate, fishingAreaName, fishingStyle, startedAt',
  catches: '++id, tripId, caughtAt',
})

/*
 * ルアーマスターを追加
 */
db.version(3).stores({
  trips: '++id, fishingDate, fishingAreaName, fishingStyle, startedAt',
  catches: '++id, tripId, caughtAt',

  lureManufacturers: '++id, &name',
  lureSeries: '++id, manufacturerId, name',
  lureModels: '++id, seriesId, name',
  lureVariants: '++id, modelId, colorName',
  myLures: '++id, variantId, active',
})
/* 放流・ペレット時刻。既存データを保持したまま追加 */
db.version(4).stores({
  tripEvents: '++id, tripId, occurredAt, type',
})

// 既存8テーブル・ID・レコードを変更せず、独立したマスターだけを追加する。
db.version(5).stores({
  rods: '++id, initialKey',
  reels: '++id, mainLineId, initialKey',
  lines: '++id, initialKey',
  tackleSets: '++id, rodId, reelId, leaderLineId',
})

// 旧12テーブルを変更しない。既存釣果への魚種補完・起動時シードは行わない。
db.version(6).stores({ fishSpecies: 'fish_id, group, display_name, origin' })

// Additive only: existing stores, keys and records remain untouched. No seed or migration writes.
db.version(7).stores({ facilities: 'id, origin, prefecture', zones: 'id, facilityId, origin', appMetadata: 'key' })

// Only add stores; no upgrade callback, backfill, or modification of the 16 existing stores.
db.version(8).stores({ tripWeatherLocations: 'tripId', tripWeatherHours: '[tripId+timestamp], tripId, timestamp, requestId', tripWeatherRequests: '++id, tripId, createdAt' })

// RC32: additive stores only. No upgrade writes, seed, backfill or ownership changes.
db.version(9).stores({
  lureVisualProfiles: 'id, &variantId, &naturalKey',
  temporaryLureColors: 'id, modelId, linkedVariantId',
})

// RC34 Phase 2: only a new empty store. No upgrade callback, seed or writes to the existing 21 stores.
db.version(10).stores({ lureMasterImportHistory: 'id, contextId, sequence, startedAt, kind, status' })
// RC41: additive, no migration writes to existing records.
db.version(11).stores({ areaMaps: 'id, facilityId, zoneId' })

// RC43: independent photo stores. No catalog/ownership/history migration writes.
db.version(12).stores({
  sharedLureColors: 'id, familyKey',
  lureColorPhotoLinks: 'variantId, sharedColorId',
  lureColorPhotos: 'id, sharedColorId, variantId, blobId',
  lurePhotoBlobs: 'id',
})

// Additive only: user-selected imports, no seed or writes to existing stores.
db.version(13).stores({ historicalTrips: 'externalId, fishingDate, facilityId, importBatchId', archivedReviews: 'reviewId, kind, importBatchId', historyImportBatches: 'id, importedAt' })

db.version(14).stores({
  tripExpenses: '[tripKind+tripId]',
  gearPurchaseEvents: 'id, purchaseDate',
  budgetSettings: 'year',
})

export const databaseConnection = { state: 'ready' as 'ready' | 'changed' | 'blocked' }
const connectionListeners = new Set<(state: typeof databaseConnection.state) => void>()
export function subscribeDatabaseConnection(listener: (state: typeof databaseConnection.state) => void) {
  connectionListeners.add(listener)
  return () => { connectionListeners.delete(listener) }
}
function notifyConnection(state: typeof databaseConnection.state) {
  databaseConnection.state = state
  for (const listener of connectionListeners) listener(state)
}
db.on('versionchange', () => {
  notifyConnection('changed')
  // Keep the page and unsaved inputs. A stale connection must not silently reopen.
  db.close({ disableAutoOpen: true })
  return false // Stop Dexie's default handler from re-enabling automatic opening.
})
db.on('blocked', () => { notifyConnection('blocked') })
db.on('ready', () => { notifyConnection('ready') }, true)
