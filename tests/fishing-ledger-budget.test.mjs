import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { after, afterEach, beforeEach, mock, test } from 'node:test'
import { localTypeScript } from '../scripts/load-local-typescript.mjs'

const runtime = await localTypeScript()
const { db } = await runtime.load('src/db/database.ts')
const { budgetBalances, effectiveBudget, ensureBudgetSettings, saveBudgetSettings, startBudgetedTrip } = await runtime.load('src/utils/ledgerBudget.ts')
const { saveGearPurchase, loadTripExpense, saveTripExpense } = await runtime.load('src/utils/ledgerRecords.ts')
const jan = () => new Date('2027-01-10T00:00:00.000Z')
const yesterday = '2027-01-09'
const stamp = jan().toISOString()
const draft = { fishingAreaName: '合成池', fishingDate: '2026-01-01', fishingStyle: 'OTHER', startedAt: jan() }
const summary = (externalId, fishingDate) => ({ externalId, fishingDate, catchCount: 0, recordGranularity: 'summary', entryKind: 'manual', source: 'synthetic' })
const detail = (id, fishingDate, endedAt) => ({ ...draft, id, fishingDate, endedAt })
const purchase = (amountYen, purchaseDate = yesterday) => ({ id: 'synthetic-purchase', purchaseDate, amountYen })
const start = (approval, clock = jan) => startBudgetedTrip(draft, approval, clock)

beforeEach(async () => {
  mock.timers.enable({ apis: ['Date'], now: jan() })
  for (const table of [db.trips, db.historicalTrips, db.tripExpenses, db.gearPurchaseEvents, db.budgetSettings]) await table.clear()
})
afterEach(() => mock.timers.reset())
after(async () => { db.close(); await runtime.close() })

test('allocates every yen and carries surplus and borrowing inside a year only', () => {
  const ordinary = budgetBalances(540_000, [55_000, 10_000])
  assert.deepEqual(ordinary.months.map(month => month.allocation), Array(12).fill(45_000))
  assert.deepEqual(ordinary.months[0], { allocation: 45_000, carry: 0, spending: 55_000, remaining: -10_000 })
  assert.deepEqual(ordinary.months[1], { allocation: 45_000, carry: -10_000, spending: 10_000, remaining: 25_000 })
  assert.equal(ordinary.annualRemaining, 475_000)
  const remainder = budgetBalances(540_005, [35_000])
  assert.deepEqual(remainder.months.map(month => month.allocation), [...Array(5).fill(45_001), ...Array(7).fill(45_000)])
  assert.equal(remainder.months[1].carry, 10_001)
  assert.equal(remainder.months[11].remaining, 505_005)
  assert.equal(budgetBalances(540_005, []).months[0].carry, 0)
  assert.equal(budgetBalances(Number.MAX_SAFE_INTEGER, []).months[11].remaining, Number.MAX_SAFE_INTEGER)
  assert.throws(() => budgetBalances(540_000, [Number.MAX_SAFE_INTEGER, 1]), /安全な整数/)
  assert.throws(() => budgetBalances(540_000, ['overflow']), /集計範囲/)
})

test('settings initialize once, inherit the last earlier settings, and save reason and history atomically', async () => {
  await assert.rejects(() => ensureBudgetSettings(2026), /2027/)
  assert.equal(await db.budgetSettings.count(), 0)
  const [first, repeated] = await Promise.all([ensureBudgetSettings(2027), ensureBudgetSettings(2027)])
  assert.deepEqual(first, { year: 2027, annualBudgetYen: 540_000, annualTripGoal: 30, changes: [] })
  assert.deepEqual(repeated, first)
  assert.equal(await db.budgetSettings.count(), 1)
  await saveGearPurchase(purchase(30_000))
  await assert.rejects(() => saveBudgetSettings(first, 530_001, 2, '  '), /理由/)
  assert.deepEqual(await db.budgetSettings.get(2027), first)
  const changed = await saveBudgetSettings(first, 530_001, 2, '合成の予算見直し')
  assert.deepEqual(changed.changes.map(change => [change.beforeYen, change.afterYen, change.reason]),
    [[540_000, 530_001, '合成の予算見直し']])
  const second = await saveBudgetSettings(changed, 600_002, 2, '合成の増額')
  assert.equal(second.changes.length, 2)
  assert.ok(second.changes[0].changedAt < second.changes[1].changedAt)
  await assert.rejects(() => saveBudgetSettings(first, 90_000, 30, '古い画面'), /開き直して/)
  assert.deepEqual(await db.budgetSettings.get(2027), second)
  const next = await ensureBudgetSettings(2030)
  assert.deepEqual(next, { year: 2030, annualBudgetYen: 600_002, annualTripGoal: 2, changes: [] })
  assert.equal(effectiveBudget([next, first], 2028).annualBudgetYen, 540_000)
  assert.deepEqual(await db.gearPurchaseEvents.toArray(), [purchase(30_000)])
})

test('selects only eligible unconfirmed trips, then prevents a second active trip independently', async () => {
  await db.trips.bulkAdd([detail(1, '2026-12-31', jan()), detail(2, yesterday), detail(3, yesterday, jan())])
  await db.historicalTrips.bulkAdd([summary('draft', yesterday), summary('zero', yesterday), summary('future', '2027-01-11')])
  await db.tripExpenses.bulkAdd([
    { tripKind: 'summary', tripId: 'draft', transport: 'none', updatedAt: stamp },
    { tripKind: 'summary', tripId: 'zero', updatedAt: stamp, confirmedAt: stamp },
  ])
  await saveGearPurchase(purchase(540_000))
  const result = await start()
  assert.deepEqual(result.due.map(row => [row.key, row.state]), [[['detail', 3], '未登録'], [['summary', 'draft'], '入力途中']])
  for (const row of result.due) {
    const snapshot = await loadTripExpense(row.key)
    const [tripKind, tripId] = row.key
    await saveTripExpense(snapshot, { tripKind, tripId, updatedAt: stamp, confirmedAt: stamp })
  }
  assert.deepEqual(await start(), { kind: 'annual', year: 2027, annualRemaining: 0 })
  await saveGearPurchase(purchase(0), purchase(540_000))
  assert.equal((await start()).trip.id, 2)
  await db.trips.update(2, { endedAt: jan() })
  assert.equal((await start()).due[0].key[1], 2)
  const previousYearDue = await start(undefined, () => new Date('2028-01-01T00:00:00.000Z'))
  assert.deepEqual(previousYearDue.due.map(row => row.key), [['summary', 'future'], ['detail', 2]])
})

test('requires a fresh approval at zero and negative monthly balance, including across JST periods', async () => {
  await saveGearPurchase(purchase(45_000))
  const first = await start()
  assert.equal(first.kind, 'borrow')
  assert.equal(first.monthlyRemaining, 0)
  assert.equal(await db.trips.count(), 0)
  await saveGearPurchase(purchase(46_000), purchase(45_000))
  const changed = await start(first.approval)
  assert.equal(changed.kind, 'borrow')
  assert.equal(changed.monthlyRemaining, -1000)
  assert.notEqual(changed.approval, first.approval)
  await db.historicalTrips.add(summary('new-expense-due', yesterday))
  assert.equal((await start(changed.approval)).kind, 'unconfirmed')
  await db.historicalTrips.delete('new-expense-due')
  const nextDay = () => new Date('2027-01-10T15:00:00.000Z')
  const fresh = await start(changed.approval, nextDay)
  assert.equal(fresh.day, '2027-01-11')
  const started = await start(fresh.approval, nextDay)
  assert.equal(started.trip.fishingDate, '2027-01-11')
  assert.equal(await db.gearPurchaseEvents.count(), 1)
  assert.equal((await db.budgetSettings.get(2027)).changes.length, 0)
})

test('allows real spending and edits beyond budget, blocks negative annual balance, and serializes starts', async () => {
  await saveGearPurchase(purchase(540_001))
  assert.deepEqual(await start(), { kind: 'annual', year: 2027, annualRemaining: -1 })
  await saveGearPurchase(purchase(44_999), purchase(540_001))
  const results = await Promise.all([start(), start()])
  assert.deepEqual(results.map(result => result.kind).sort(), ['active', 'started'])
  assert.equal(await db.trips.count(), 1)
  assert.equal((await db.trips.toArray())[0].fishingDate, '2027-01-10')
})

test('fails closed on reading settings or crossing midnight during the final transaction', async () => {
  let ticks = 0
  const rollover = () => new Date(ticks++ ? '2027-01-10T15:00:00Z' : '2027-01-10T14:59:59Z')
  await assert.rejects(() => start(undefined, rollover), /日付が変わりました/)
  assert.equal(await db.trips.count(), 0)
  assert.equal(await db.budgetSettings.count(), 0)
  await ensureBudgetSettings(2027)
  const fail = () => { throw new Error('合成の読取り障害') }
  db.budgetSettings.hook('reading', fail)
  try { await assert.rejects(() => start(), /読取り障害/) }
  finally { db.budgetSettings.hook('reading').unsubscribe(fail) }
  assert.equal(await db.trips.count(), 0)
  assert.equal((await start()).kind, 'started')
})

test('the first budget year begins at JST midnight and prior unconfirmed records carry no restriction', async () => {
  const before = () => new Date('2026-12-31T14:59:59Z')
  const after = () => new Date('2026-12-31T15:00:00Z')
  await db.historicalTrips.add(summary('previous-year', '2026-12-31'))
  const prior = await start(undefined, before)
  assert.equal(prior.kind, 'started')
  assert.equal(await db.budgetSettings.count(), 0)
  await db.trips.update(prior.trip.id, { endedAt: before() })
  const first = await start(undefined, after)
  assert.equal(first.kind, 'started')
  assert.equal(first.trip.fishingDate, '2027-01-01')
  assert.equal((await db.budgetSettings.get(2027)).annualBudgetYen, 540_000)
  assert.equal(await db.budgetSettings.count(), 1)
})
