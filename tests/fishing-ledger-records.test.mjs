import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { localTypeScript } from '../scripts/load-local-typescript.mjs'

const runtime = await localTypeScript()
const { db } = await runtime.load('src/db/database.ts')
const {
  createRetrospectiveTrip, deleteGearPurchase, deleteSummaryTrip, loadTripExpense, readWholeNumber, sameDayTrips,
  saveGearPurchase, saveSummaryTrip, saveTripExpense, validateActualDay,
} = await runtime.load('src/utils/ledgerRecords.ts')
const { registerCatch, registerRetrospectiveCatch } = await runtime.load('src/utils/catchRegistration.ts')
const { saveTripInformation } = await runtime.load('src/utils/tripEditing.ts')

const start = new Date('2026-10-10T01:00:00Z')
const end = new Date('2026-10-10T02:00:00Z')
const updatedAt = '2026-10-10T03:00:00.000Z'
const trip = { id: 13, fishingDate: '2026-10-10', fishingAreaName: 'Synthetic Pond', fishingStyle: 'OTHER', startedAt: start, endedAt: end }
const catchRecord = { id: 1, tripId: 13, caughtAt: start, lureName: 'Synthetic Lure' }
const summary = { externalId: '13', fishingDate: trip.fishingDate, entryKind: 'manual', recordGranularity: 'summary', source: 'manual', catchCount: 0 }
const purchase = { id: 'purchase-1', purchaseDate: trip.fishingDate, amountYen: 120 }
const detailExpense = { tripKind: 'detail', tripId: 13, updatedAt, permitYen: 100 }

beforeEach(async () => {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) await table.clear()
    await db.trips.add(trip)
    await db.catches.add(catchRecord)
  })
})
after(async () => { db.close(); await runtime.close() })

test('date boundary follows JST and numeric input rejects exponent, unsafe, fractional and negative values', () => {
  assert.throws(() => validateActualDay('2027-01-01', new Date('2026-12-31T14:59:59Z')), /今日以前/)
  validateActualDay('2027-01-01', new Date('2026-12-31T15:00:00Z'))
  for (const value of ['', '-1', '0.5', '1e2', '9007199254740992']) assert.throws(() => readWholeNumber(value, '金額'), /整数/)
  assert.equal(readWholeNumber('0', '金額'), 0)
  assert.equal(readWholeNumber('9007199254740991', '金額'), Number.MAX_SAFE_INTEGER)
})

test('expenses preserve three states, separate colliding IDs and require review of changes and removals', async () => {
  const review = JSON.stringify(await sameDayTrips(trip.fishingDate))
  await saveSummaryTrip(summary, undefined, review)
  const before = await loadTripExpense(['detail', 13])
  assert.equal(before.expense, undefined)
  const draft = await saveTripExpense(before, detailExpense)
  assert.equal(draft.expense.confirmedAt, undefined)
  const checked = await saveTripExpense(draft, { ...detailExpense, confirmedAt: updatedAt })
  await assert.rejects(() => saveTripExpense(checked, { ...checked.expense, permitYen: 200 }), /再確認/)
  const { permitYen, ...removed } = detailExpense
  await assert.rejects(() => saveTripExpense(checked, removed), /削除を確認/)
  await saveTripExpense(checked, { ...removed, transport: 'none' }, true)
  const free = await saveTripExpense(await loadTripExpense(['summary', '13']), {
    tripKind: 'summary', tripId: '13', updatedAt, confirmedAt: updatedAt, transport: 'none',
  })
  assert.equal(free.expense.confirmedAt, updatedAt)
  assert.equal((await loadTripExpense(['detail', 13])).expense.confirmedAt, undefined)
  assert.deepEqual(await db.catches.toArray(), [catchRecord])
})

test('failed or stale expense writes leave trips and catches intact and can be retried', async () => {
  const original = await loadTripExpense(['detail', 13])
  const fail = () => { throw new Error('synthetic expense failure') }
  db.tripExpenses.hook('creating', fail)
  try { await assert.rejects(() => saveTripExpense(original, detailExpense), /synthetic expense failure/) }
  finally { db.tripExpenses.hook('creating').unsubscribe(fail) }
  assert.deepEqual(await db.trips.toArray(), [trip])
  assert.deepEqual(await db.catches.toArray(), [catchRecord])
  const result = await saveTripExpense(original, detailExpense)
  await assert.rejects(() => saveTripExpense(original, { ...detailExpense, permitYen: 200 }), /変更されました/)
  assert.deepEqual(await db.tripExpenses.toArray(), [result.expense])
  await assert.rejects(() => loadTripExpense(['summary', 'missing']), /見つかりません/)
})

test('purchase retries, acknowledgement recheck and editing use stable IDs; equal checkouts stay separate', async () => {
  const normalTransaction = db.transaction
  db.transaction = async function (...args) {
    await normalTransaction.apply(this, args)
    throw new Error('synthetic lost acknowledgement')
  }
  try { await saveGearPurchase(purchase) }
  finally { db.transaction = normalTransaction }
  await Promise.all([saveGearPurchase(purchase), saveGearPurchase(purchase)])
  assert.equal(await db.gearPurchaseEvents.count(), 1)
  await saveGearPurchase({ ...purchase, id: 'purchase-2' })
  await saveGearPurchase({ ...purchase, amountYen: 125 }, purchase)
  await assert.rejects(() => deleteGearPurchase(purchase), /変更されました/)
  await deleteGearPurchase({ ...purchase, amountYen: 125 })
  assert.deepEqual(await db.gearPurchaseEvents.toArray(), [{ ...purchase, id: 'purchase-2' }])
  await assert.rejects(() => saveGearPurchase({ ...purchase, purchaseDate: '2099-12-31' }), /今日以前/)
})

test('annual yen totals serialize across different events and guard cross-year date edits', async () => {
  const outcomes = await Promise.allSettled([
    saveGearPurchase({ ...purchase, amountYen: Number.MAX_SAFE_INTEGER }),
    saveTripExpense(await loadTripExpense(['detail', 13]), detailExpense),
  ])
  assert.equal(outcomes.filter(result => result.status === 'fulfilled').length, 1)
  assert.match(outcomes.find(result => result.status === 'rejected').reason.message, /合計/)
  if (await db.gearPurchaseEvents.get(purchase.id)) await deleteGearPurchase({ ...purchase, amountYen: Number.MAX_SAFE_INTEGER })
  if (!await db.tripExpenses.get(['detail', 13])) await saveTripExpense(await loadTripExpense(['detail', 13]), detailExpense)
  await saveGearPurchase({ ...purchase, purchaseDate: '2025-12-31', amountYen: Number.MAX_SAFE_INTEGER })
  await assert.rejects(() => saveTripInformation(trip, { ...trip, fishingDate: '2025-12-31' }), /合計/)
  assert.deepEqual(await db.trips.get(13), trip)
})

test('summary candidates require explicit review and deletion rolls back with the related fee', async () => {
  await assert.rejects(() => saveSummaryTrip(summary), /同日の記録/)
  const reviewed = JSON.stringify(await sameDayTrips(summary.fishingDate))
  await saveSummaryTrip(summary, undefined, reviewed)
  await saveSummaryTrip(summary, undefined, reviewed)
  assert.equal(await db.historicalTrips.count(), 1)
  await saveSummaryTrip({ ...summary, catchCount: 2 }, summary)
  await saveTripExpense(await loadTripExpense(['summary', '13']), { ...detailExpense, tripKind: 'summary', tripId: '13' })
  const selected = await loadTripExpense(['summary', '13'])
  await saveTripExpense(selected, { ...selected.expense, foodYen: 50 })
  await assert.rejects(() => deleteSummaryTrip(selected), /変更されました/)
  const current = await loadTripExpense(['summary', '13'])
  const fail = () => { throw new Error('synthetic delete failure') }
  db.historicalTrips.hook('deleting', fail)
  try { await assert.rejects(() => deleteSummaryTrip(current), /synthetic delete failure/) }
  finally { db.historicalTrips.hook('deleting').unsubscribe(fail) }
  assert.deepEqual(await loadTripExpense(['summary', '13']), current)
  await deleteSummaryTrip(current)
  assert.equal(await db.historicalTrips.count(), 0)
  assert.equal(await db.tripExpenses.count(), 0)
  assert.deepEqual(await db.catches.toArray(), [catchRecord])
})

test('detailed retrospective entries use actual times and preserve the ordinary catch guard', async () => {
  const { id, ...draft } = trip
  await assert.rejects(() => createRetrospectiveTrip(draft), /同日の記録/)
  const newId = await createRetrospectiveTrip(draft, JSON.stringify(await sameDayTrips(draft.fishingDate)))
  await assert.rejects(() => createRetrospectiveTrip({ ...draft, fishingDate: '2026-10-11' }), /実際の開始/)
  const selection = { kind: 'manual', lureName: 'Synthetic retrospective', lureColor: '' }
  const capture = { tripId: newId, caughtAt: new Date('2026-10-10T01:40:00Z') }
  await assert.rejects(() => registerCatch(capture, selection), /終了/)
  await assert.rejects(() => registerRetrospectiveCatch({ ...capture, caughtAt: new Date('2026-10-10T03:00:00Z') }, selection), /実際の釣果日時/)
  await registerRetrospectiveCatch(capture, selection)
  const [record] = await db.catches.where('tripId').equals(newId).toArray()
  assert.equal(record.caughtAt.toISOString(), '2026-10-10T01:40:00.000Z')
  assert.deepEqual(await db.tripExpenses.toArray(), [])
})
