import { db, historyDate, reviewText, validateHistoricalTrip, validateArchivedReview, validateReviewJson, tripExpenseTotal,
  type HistoricalTrip, type ArchivedReview, type ReviewJson, type FishingTrip } from '../db/database'

type Facility = { id: string; name: string; aliases?: string[] }
type ImportedHistoricalTrip = Extract<HistoricalTrip, { entryKind?: undefined }>
export interface HistoryPackage { trips: ImportedHistoricalTrip[]; reviews: ArchivedReview[] }
export interface HistoryPreviewRow { trip: ImportedHistoricalTrip; status: 'new' | 'existing' | 'conflict'; unresolved: boolean; reason?: string }
export interface ReviewPreviewRow { review: ArchivedReview; status: 'new' | 'existing' | 'conflict' }
export interface HistoryPreview { rows: HistoryPreviewRow[]; reviews: ReviewPreviewRow[]; signature: string }
const object = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('インポートにはJSONオブジェクトが必要です。')
  return v as Record<string, unknown>
}
export const normalizeFacilityName = (s: string) => s.normalize('NFKC').replace(/[\s・･]/g,'').toLocaleLowerCase('ja-JP')
export function resolveHistoryFacility(t: { facilityId?: string; facilityIdCandidate?: string | null; fishingAreaName?: string }, facilities: Facility[]): string | undefined {
  const candidate = t.facilityId ?? t.facilityIdCandidate
  if (candidate && facilities.some(f=>f.id===candidate)) return candidate
  if (!t.fishingAreaName) return undefined
  const name = normalizeFacilityName(t.fishingAreaName)
  const matches = facilities.filter(f=>[f.name,...(f.aliases??[])].some(n=>normalizeFacilityName(n)===name))
  return matches.length === 1 ? matches[0]!.id : undefined
}
function originalReview(value: unknown): ArchivedReview {
  const r = object(value)
  validateReviewJson(r)
  if (!reviewText(r.reviewId) || !reviewText(r.title) || !historyDate(r.asOf) || !historyDate(r.periodStart) || !historyDate(r.periodEnd) || r.status !== 'snapshot' ||
    !Array.isArray(r.reviewNotes) || r.reviewNotes.some(n=>!n || typeof n !== 'object' || Array.isArray(n) || !reviewText(n.topic) || !reviewText(n.text)) ||
    !Array.isArray(r.limitations) || !r.limitations.every(reviewText)) throw new Error('元の反省会レビューの形式が不正です。')
  const total = object(r.total)
  if (!Number.isSafeInteger(total.n) || (total.n as number) < 0 || !Number.isSafeInteger(total.total) || (total.total as number) < 0) throw new Error('レビューの件数・捕獲合計が不正です。')
  for (const key of ['annual','monthly','season','sites','hour','lures','ranges','actions','speeds','recentReferenceOnly']) {
    if (r[key] !== undefined && (!Array.isArray(r[key]) || (r[key] as unknown[]).some(v=>!v||typeof v!=='object'||Array.isArray(v)))) throw new Error('レビューの集計表が不正です。')
  }
  const review: ArchivedReview = {
    reviewId: r.reviewId, title: r.title, analyst: 'ようこちゃん', kind: 'original', asOf:r.asOf, periodStart:r.periodStart, periodEnd:r.periodEnd,
    dataScope: 'ユーザー選択ファイルの固定スナップショット。recentReferenceOnlyは参照のみ。',
    definitions: ['暦年。春3–5月、夏6–8月、秋9–11月、冬12–2月。', 'つ抜け10匹以上、低釣果4匹以下、好釣果20匹以上。', '時間は休憩を含む経過時間。イベント回収率は捕獲/(捕獲+バラシ)。'],
    limitations: [...r.limitations] as string[], sources: ['ユーザー選択の旧釣行・反省会インポートJSON'], relatedReviewIds: [],
    snapshot: structuredClone(r) as ReviewJson, annotations: [], revisions: [],
  }
  validateArchivedReview(review); return review
}
function validateImportedTrip(value: unknown): asserts value is ImportedHistoricalTrip {
  validateHistoricalTrip(value)
  if (value.entryKind === 'manual' || value.importBatchId !== undefined || value.facilityId !== undefined) {
    throw new Error('専用インポートに手入力の釣行・内部IDは指定できません。')
  }
}

export function validateHistoryPackage(value: unknown): HistoryPackage {
  const p = object(value)
  let trips: ImportedHistoricalTrip[], reviews: ArchivedReview[]
  if (p.format === 'areavision-historical-review-import' && p.version === 1) {
    if (!Array.isArray(p.historicalTrips) || p.historicalTrips.length > 10000) throw new Error('historicalTrips配列が必要です。')
    // Internal provenance and resolved links are assigned by this app, never trusted from import files.
    trips = p.historicalTrips.map(t=>{ validateImportedTrip(t); return structuredClone(t) })
    reviews = p.review === undefined ? [] : [originalReview(p.review)]
    const v = object(p.validation)
    if (!Number.isSafeInteger(v.historicalTripCount) || !Number.isSafeInteger(v.historicalCatchTotal) || v.historicalTripCount !== trips.length ||
      v.historicalCatchTotal !== trips.reduce((s,t)=>s+t.catchCount,0)) throw new Error('旧釣行の件数・捕獲合計がvalidationと一致しません。')
  } else if (p.format === 'fish-log-review-import' && p.version === 1) {
    if (!Array.isArray(p.reviews) || !p.reviews.length || p.reviews.length > 1000) throw new Error('reviews配列が必要です。')
    trips = []; reviews = p.reviews.map(r=>{ validateArchivedReview(r); if (r.importBatchId !== undefined) throw new Error('レビューに内部移行IDは指定できません。'); return structuredClone(r) })
  } else throw new Error('旧釣行・反省会専用のformat/versionではありません。フルバックアップはホームから復元してください。')
  if (new Set(trips.map(t=>t.externalId)).size !== trips.length || new Set(reviews.map(r=>r.reviewId)).size !== reviews.length) throw new Error('外部IDまたはレビューIDが重複しています。')
  const total=trips.reduce((s,t)=>s+t.catchCount,0)
  if (!Number.isSafeInteger(total)) throw new Error('捕獲合計が大きすぎます。')
  return {trips,reviews}
}
function tripContent(t: HistoricalTrip) {
  return JSON.stringify([t.externalId,t.fishingDate,t.fishingStyle,t.fishingAreaName,t.catchCount,t.source,t.recordGranularity,t.entryKind])
}
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return '['+value.map(canonicalJson).join(',')+']'
  if (value && typeof value === 'object') return '{'+Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+canonicalJson(v)).join(',')+'}'
  return JSON.stringify(value) ?? 'null'
}
export function reviewContent(r: ArchivedReview) {
  return canonicalJson([r.reviewId,r.title,r.analyst,r.kind,r.asOf,r.periodStart,r.periodEnd,r.dataScope,r.definitions,r.limitations,r.sources,r.relatedReviewIds,r.snapshot])
}
function reviewVersion(r: ArchivedReview) { return canonicalJson([reviewContent(r),r.annotations,r.revisions]) }
function containsReviewHistory(existing: ArchivedReview, incoming: ArchivedReview) {
  return incoming.annotations.every(a=>existing.annotations.some(b=>canonicalJson(a)===canonicalJson(b))) &&
    incoming.revisions.every(a=>existing.revisions.some(b=>canonicalJson(a)===canonicalJson(b)))
}
function buildPreview(input: HistoryPackage, old: HistoricalTrip[], detail: FishingTrip[], reviews: ArchivedReview[], facilities: Facility[]): HistoryPreview {
  const prepared = input.trips.map(t=>{const facilityId=resolveHistoryFacility(t,facilities);return {...t,...(facilityId?{facilityId}:{})}})
  const location = (t: HistoricalTrip | FishingTrip) => resolveHistoryFacility(t, facilities) ??
    (t.fishingAreaName ? 'name:'+normalizeFacilityName(t.fishingAreaName) : undefined)
  const possiblySameTrip = (existing: HistoricalTrip | FishingTrip, incoming: HistoricalTrip) => {
    if (existing.fishingDate !== incoming.fishingDate) return false
    const manual = 'entryKind' in existing && existing.entryKind === 'manual'
    const existingLocation = location(existing)
    return (existing.fishingStyle === incoming.fishingStyle || manual && existing.fishingStyle === undefined) &&
      (existingLocation === location(incoming) || manual && existingLocation === undefined)
  }
  const rows = prepared.map((trip,i): HistoryPreviewRow => {
    const existing=old.find(t=>t.externalId===trip.externalId)
    const unresolved=!trip.facilityId
    if(existing) return {trip,status:tripContent(existing)===tripContent(trip)?'existing':'conflict',unresolved,reason:'同じ外部ID。既存記録は上書きしません。'}
    const collision=[...old,...detail,...prepared.filter((_,j)=>j!==i)].some(t=>possiblySameTrip(t,trip))
    return {trip,status:collision?'conflict':'new',unresolved,reason:collision?'同日の重複候補があります。施設・釣り種が不明な手入力の釣行も照合します。別釣行なら明示して追加できます。':undefined}
  })
  const reviewRows=input.reviews.map((review): ReviewPreviewRow=>{
    const existing=reviews.find(r=>r.reviewId===review.reviewId)
    const inRevision=existing?.revisions.some(r=>{
      try { validateArchivedReview(r.snapshot); return reviewVersion(r.snapshot)===reviewVersion(review) } catch { return false }
    })
    const same=existing && reviewContent(existing)===reviewContent(review) && containsReviewHistory(existing,review)
    return {review,status:!existing?'new':same||inRevision?'existing':'conflict'}
  })
  // Include all source data used by conflict detection. Re-check inside the write transaction.
  return {rows,reviews:reviewRows,signature:JSON.stringify([old,detail,reviews,facilities,input])}
}
const tables = () => [db.historicalTrips,db.archivedReviews,db.historyImportBatches,db.trips,db.facilities]
async function readPreview(input: HistoryPackage) {
  const [old,detail,reviews,facilities]=await Promise.all([db.historicalTrips.toArray(),db.trips.toArray(),db.archivedReviews.toArray(),db.facilities.toArray()])
  return buildPreview(input,old,detail,reviews,facilities.filter(f=>typeof f.name==='string').map(f=>({id:f.id,name:f.name as string,aliases:Array.isArray(f.aliases)?f.aliases as string[]:[]})))
}
export async function previewHistory(input: HistoryPackage) {
  return db.transaction('r',tables(),()=>readPreview(input))
}
export interface ImportDecisions { trips: Record<string,'skip'|'separate'>; reviews: Record<string,'skip'|'revision'> }
export async function applyHistory(input: HistoryPackage, preview: HistoryPreview, decisions: ImportDecisions) {
  // Revalidate a caller-supplied plan; neither UI state nor a stale preview is trusted.
  input.trips.forEach(validateImportedTrip); input.reviews.forEach(validateArchivedReview)
  if(new Set(input.trips.map(t=>t.externalId)).size!==input.trips.length || new Set(input.reviews.map(r=>r.reviewId)).size!==input.reviews.length) throw new Error('IDが重複しています。')
  return db.transaction('rw',tables(),async()=>{
    const current=await readPreview(input)
    if(current.signature!==preview.signature)throw new Error('プレビュー後にデータが変わりました。ファイルを選び直してください。')
    const batch={id:crypto.randomUUID(),importedAt:new Date().toISOString(),externalIds:[] as string[],reviewIds:[] as string[]}
    for(const row of current.rows){
      if(row.status==='existing')continue
      if(row.status==='conflict'){
        const choice=decisions.trips[row.trip.externalId]
        if(!choice)throw new Error('すべての競合を確認してください。')
        if(choice==='skip')continue
        if(await db.historicalTrips.get(row.trip.externalId))throw new Error('同じ外部IDの内容は上書きできません。')
      }
      await db.historicalTrips.add({...row.trip,importBatchId:batch.id});batch.externalIds.push(row.trip.externalId)
    }
    for(const row of current.reviews){
      if(row.status==='existing')continue
      if(row.status==='conflict'){
        const choice=decisions.reviews[row.review.reviewId]
        if(!choice)throw new Error('レビューの競合を確認してください。')
        if(choice==='skip')continue
        const old=await db.archivedReviews.get(row.review.reviewId)
        if(!old)throw new Error('レビューが見つかりません。')
        // Original snapshot and author metadata remain immutable. Alternative content is a revision.
        const incoming=structuredClone(row.review) as unknown as ReviewJson
        await db.archivedReviews.update(old.reviewId,{revisions:[...old.revisions,{at:batch.importedAt,snapshot:incoming}]})
      }else{
        await db.archivedReviews.add({...row.review,importBatchId:batch.id});batch.reviewIds.push(row.review.reviewId)
      }
    }
    if(batch.externalIds.length||batch.reviewIds.length)await db.historyImportBatches.add(batch)
    return batch
  })
}
async function readBatchExpenses(id: string) {
  const trips = await db.historicalTrips.where('importBatchId').equals(id).sortBy('externalId')
  const expenses = await db.tripExpenses.bulkGet(trips.map(trip => ['summary', trip.externalId]))
  return trips.flatMap((trip, index) => {
    const expense = expenses[index]
    return expense ? [{ id: trip.externalId, date: trip.fishingDate, name: trip.fishingAreaName, expense }] : []
  })
}

export async function previewHistoryBatchUndo(id: string) {
  return db.transaction('r', db.historicalTrips, db.tripExpenses, async () => {
    const rows = await readBatchExpenses(id)
    return {
      expenses: rows.map(row => ({ date: row.date, name: row.name, amountYen: tripExpenseTotal(row.expense) })),
      expenseSignature: JSON.stringify(rows),
    }
  })
}

export async function undoHistoryBatch(id: string, expectedExpenses?: string) {
  return db.transaction('rw',db.historicalTrips,db.archivedReviews,db.historyImportBatches,db.tripExpenses,async()=>{
    const batch=await db.historyImportBatches.get(id)
    if(!batch)throw new Error('移行履歴が見つかりません。')
    const reviews=await db.archivedReviews.where('importBatchId').equals(id).toArray()
    if(reviews.some(r=>r.annotations.length||r.revisions.length))throw new Error('追記・履歴のあるレビューがあります。バックアップしてから確認してください。')
    const expenses = await readBatchExpenses(id)
    if (JSON.stringify(expenses) !== (expectedExpenses ?? '[]')) {
      throw new Error('取消対象の釣行費用を確認し直してください。')
    }
    await db.tripExpenses.bulkDelete(expenses.map(row => ['summary', row.id]))
    await db.historicalTrips.where('importBatchId').equals(id).delete()
    await db.archivedReviews.where('importBatchId').equals(id).delete()
    await db.historyImportBatches.delete(id)
  })
}
export async function linkHistoryFacility(externalId: string, facilityId?: string) {
  await db.transaction('rw',db.historicalTrips,db.facilities,async()=>{
    if(facilityId&&!await db.facilities.get(facilityId))throw new Error('施設が見つかりません。')
    if(!await db.historicalTrips.update(externalId,{facilityId}))throw new Error('旧釣行が見つかりません。')
  })
}
export async function annotateReview(reviewId: string, text: string) {
  if(!reviewText(text))throw new Error('追記内容を入力してください（20000文字以内）。')
  await db.transaction('rw',db.archivedReviews,async()=>{
    const review=await db.archivedReviews.get(reviewId);if(!review)throw new Error('レビューが見つかりません。')
    await db.archivedReviews.update(reviewId,{annotations:[...review.annotations,{at:new Date().toISOString(),text}]})
  })
}
export function escapeReviewHtml(text: string) { return text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!)) }
export function reviewHtml(review: ArchivedReview) {
  return `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeReviewHtml(review.title)}</title><style>body{font:16px system-ui;max-width:960px;margin:2rem auto;padding:1rem}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>${escapeReviewHtml(review.title)}</h1><p>固定スナップショット / ${escapeReviewHtml(review.analyst)} / ${escapeReviewHtml(review.asOf)}</p><pre>${escapeReviewHtml(JSON.stringify(review,null,2))}</pre></html>`
}
export function downloadHistoryFile(name: string, text: string, type: string) {
  const url=URL.createObjectURL(new Blob([text],{type})),link=document.createElement('a')
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
