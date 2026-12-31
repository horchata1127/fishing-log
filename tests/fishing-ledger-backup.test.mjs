import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import Dexie from 'dexie'
import { localTypeScript } from '../scripts/load-local-typescript.mjs'

const runtime = await localTypeScript()
const { db, ledgerTableNames } = await runtime.load('src/db/database.ts')
const { createBackup, importBackup } = await runtime.load('src/utils/backup.ts')
const { historyBackupScenario, historyScenario } = await runtime.load('tests/historyFixture.ts')
const { ledgerV13Schema } = await runtime.load('tests/ledgerV13Schema.ts')
const { analysisTrips, annualStats, detailedAnalysis } = await runtime.load('src/utils/annualAnalysis.ts')
const { validateHistoryPackage, previewHistory, applyHistory, previewHistoryBatchUndo, undoHistoryBatch } =
  await runtime.load('src/utils/historyImport.ts')
const { getTripDeletionSummary, deleteFishingTrip } = await runtime.load('src/utils/tripDeletion.ts')

const dateTime = '2027-01-09T03:00:00.000Z'
const manual = {
  externalId: '1', entryKind: 'manual', source: 'synthetic', fishingDate: '2027-01-09',
  catchCount: 0, recordGranularity: 'summary',
}
const detailExpense = { tripKind: 'detail', tripId: 1, permitYen: 1230, updatedAt: dateTime }
const summaryExpense = { tripKind: 'summary', tripId: '1', transport: 'none', updatedAt: dateTime, confirmedAt: dateTime }
const settings = {
  year: 2027, annualBudgetYen: 530001, annualTripGoal: 30,
  changes: [
    { beforeYen: 540000, afterYen: 550000, changedAt: dateTime, reason: 'Synthetic increase' },
    { beforeYen: 550000, afterYen: 530001, changedAt: '2027-02-01T00:00:00.000Z', reason: 'Synthetic reduction' },
  ],
}
const purchase = { id: 'synthetic-purchase', purchaseDate: '2027-01-09', amountYen: 560, memo: 'Synthetic purchase' }
const asJson = value => JSON.parse(JSON.stringify(value))
const file = value => new File([JSON.stringify(value)], 'synthetic-ledger.json')
const snapshot = async () => Object.fromEntries(await Promise.all(db.tables.map(async table => [table.name, await table.toArray()])))

beforeEach(async () => {
  await db.open()
  for (const table of db.tables) await table.clear()
  await importBackup(file(historyBackupScenario()))
})

after(async () => {
  db.close()
  await runtime.close()
})

async function seedLedger() {
  await db.historicalTrips.add(manual)
  await db.tripExpenses.bulkAdd([detailExpense, summaryExpense])
  await db.gearPurchaseEvents.add(purchase)
  await db.budgetSettings.add(settings)
}

function legacyBackup(version) {
  const backup = historyBackupScenario()
  backup.version = version
  const requiredFrom = {
    4: ['rods', 'reels', 'lines', 'tackleSets'],
    5: ['fishSpecies'],
    6: ['facilities', 'zones', 'appMetadata'],
    7: ['tripWeatherLocations', 'tripWeatherHours', 'tripWeatherRequests'],
    8: ['lureVisualProfiles', 'temporaryLureColors'],
    9: ['lureMasterImportHistory'],
    12: ['areaMaps'],
    13: ['historicalTrips', 'archivedReviews', 'historyImportBatches'],
  }
  for (const [firstVersion, names] of Object.entries(requiredFrom)) {
    if (version >= Number(firstVersion)) for (const name of names) backup.data[name] = []
  }
  if (version === 1) delete backup.data.tripEvents
  return backup
}

for (let version = 1; version <= 13; version++) {
  test(`v${version} restores records and clears all current ledger data even for reused trip IDs`, async () => {
    await seedLedger()
    await importBackup(file(legacyBackup(version)))
    for (const name of ledgerTableNames) assert.equal(await db.table(name).count(), 0, name)
    assert.equal(await db.historicalTrips.count(), 0)
    assert.deepEqual(asJson(await db.trips.toArray()), historyBackupScenario().data.trips)
    assert.deepEqual(asJson(await db.catches.toArray()), historyBackupScenario().data.catches)
  })
}

test('v14 round-trip preserves both expense parents, zero catches, explicit free confirmation and budget changes', async () => {
  await seedLedger()
  await db.gearPurchaseEvents.add({ ...purchase, id: 'synthetic-other-checkout' })
  assert.deepEqual(await db.tripExpenses.get(['detail', 1]), detailExpense)
  assert.deepEqual(await db.tripExpenses.get(['summary', '1']), summaryExpense)
  await assert.rejects(() => db.tripExpenses.add({ ...summaryExpense, foodYen: 1 }), { name: 'ConstraintError' })

  const backup = asJson(await createBackup())
  assert.equal(backup.version, 14)
  await importBackup(file(legacyBackup(2)))
  await importBackup(file(backup))
  const restored = asJson(await createBackup())
  for (const name of [...ledgerTableNames, 'trips', 'catches', 'historicalTrips']) {
    assert.deepEqual(restored.data[name], backup.data[name], name)
  }
  const event = restored.data.lureMasterImportHistory.at(-1)
  assert.equal(event.sourceBackupVersion, 14)
  const trips = await db.trips.toArray()
  const catches = await db.catches.toArray()
  const rows = analysisTrips(trips, [await db.historicalTrips.get('1')], catches)
  assert.equal(annualStats(rows).n, 3)
  assert.equal(annualStats(rows).total, 2)
  assert.equal(detailedAnalysis(trips, catches, rows).n, 2)
  const summary = rows.find(row => row.granularity === 'summary')
  assert.equal(summary.count, 0)
  assert.equal(summary.facility, '未設定')
})

test('manual summary alone requires v14 and older historic rows keep the v13 format', async () => {
  const input = validateHistoryPackage(historyScenario())
  await applyHistory(input, await previewHistory(input), { trips: {}, reviews: {} })
  assert.equal((await createBackup()).version, 13)
  await db.historicalTrips.add(manual)
  const backup = asJson(await createBackup())
  assert.equal(backup.version, 14)
  assert.deepEqual(backup.data.tripExpenses, [])
  const invalid = structuredClone(backup)
  invalid.version = 13
  for (const name of ledgerTableNames) delete invalid.data[name]
  await assert.rejects(() => importBackup(file(invalid)), /v14/)
})

test('invalid ledger rows and totals are rejected before the first database write', async () => {
  await seedLedger()
  const backup = asJson(await createBackup())
  const before = await snapshot()
  const cases = [
    ['missing array', /配列/, data => delete data.tripExpenses],
    ['bad reference', /釣行参照/, data => { data.tripExpenses[0].tripId = 999 }],
    ['mixed ID types', /釣行参照/, data => { data.tripExpenses[0].tripKind = 'summary' }],
    ['duplicate expense', /重複/, data => { data.tripExpenses.push(data.tripExpenses[0]) }],
    ['unsafe amount', /円整数/, data => { data.tripExpenses[0].foodYen = Number.MAX_SAFE_INTEGER + 1 }],
    ['fractional amount', /円整数/, data => { data.tripExpenses[0].foodYen = 1.5 }],
    ['negative amount', /円整数/, data => { data.tripExpenses[0].foodYen = -1 }],
    ['expense total overflow', /合計/, data => { data.tripExpenses[0].foodYen = Number.MAX_SAFE_INTEGER }],
    ['annual total overflow', /合計/, data => {
      data.tripExpenses[1].foodYen = Number.MAX_SAFE_INTEGER
      data.gearPurchaseEvents[0].amountYen = 1
    }],
    ['purchase date', /購入日/, data => { data.gearPurchaseEvents[0].purchaseDate = '2027-02-29' }],
    ['purchase duplicate', /重複/, data => { data.gearPurchaseEvents.push(data.gearPurchaseEvents[0]) }],
    ['budget duplicate', /重複/, data => { data.budgetSettings.push(data.budgetSettings[0]) }],
    ['budget reason', /変更履歴/, data => { data.budgetSettings[0].changes[0].reason = '  ' }],
    ['budget timestamp', /変更履歴/, data => { data.budgetSettings[0].changes[0].changedAt = '2027-02-29' }],
    ['budget chain', /変更履歴/, data => { data.budgetSettings[0].changes[1].beforeYen = 42 }],
    ['budget latest value', /最新/, data => { data.budgetSettings[0].annualBudgetYen = 42 }],
    ['made-up catch time', /集計形式/, data => { data.historicalTrips[0].startedAt = dateTime }],
    ['foreign manual batch', /取込情報/, data => { data.historicalTrips[0].importBatchId = 'external' }],
  ]
  let writes = 0
  const countWrite = () => { writes++ }
  for (const table of db.tables) for (const event of ['creating', 'updating', 'deleting']) table.hook(event, countWrite)
  try {
    for (const [name, pattern, mutate] of cases) {
      const invalid = structuredClone(backup)
      mutate(invalid.data)
      await assert.rejects(() => importBackup(file(invalid)), pattern, name)
      assert.deepEqual(await snapshot(), before, name)
    }
    assert.equal(writes, 0)
  } finally {
    for (const table of db.tables) for (const event of ['creating', 'updating', 'deleting']) table.hook(event).unsubscribe(countWrite)
  }
})

test('late restore failure rolls back cleared ledger stores and core data', async () => {
  await seedLedger()
  const backup = asJson(await createBackup())
  backup.data.trips[0].fishingAreaName = 'Incoming site'
  backup.data.tripExpenses[0].foodYen = 222
  backup.data.gearPurchaseEvents[0].amountYen = 333
  backup.data.budgetSettings[0].annualTripGoal = 40
  const before = await snapshot()
  const fail = () => { throw new Error('injected late restore failure') }
  db.catches.hook('creating', fail)
  try {
    await assert.rejects(() => importBackup(file(backup)), /injected late restore failure/)
  } finally {
    db.catches.hook('creating').unsubscribe(fail)
  }
  assert.deepEqual(await snapshot(), before)
})

test('batch undo protects changed expenses, then cascades only the confirmed imported summaries', async () => {
  await seedLedger()
  const input = validateHistoryPackage(historyScenario())
  const batch = await applyHistory(input, await previewHistory(input), { trips: {}, reviews: {} })
  const expense = { ...summaryExpense, tripId: batch.externalIds[0], foodYen: 101 }
  await db.tripExpenses.add(expense)
  const preview = await previewHistoryBatchUndo(batch.id)
  assert.deepEqual(preview.expenses.map(row => row.amountYen), [101])
  const changed = { ...expense, foodYen: 202 }
  await db.tripExpenses.put(changed)
  const before = await snapshot()
  await assert.rejects(() => undoHistoryBatch(batch.id), /費用/)
  await assert.rejects(() => undoHistoryBatch(batch.id, preview.expenseSignature), /費用/)
  assert.deepEqual(await snapshot(), before)
  await undoHistoryBatch(batch.id, (await previewHistoryBatchUndo(batch.id)).expenseSignature)
  assert.equal(await db.historyImportBatches.count(), 0)
  assert.equal(await db.historicalTrips.count(), 1)
  assert.equal(await db.tripExpenses.get(['summary', expense.tripId]), undefined)
  assert.deepEqual(await db.tripExpenses.get(['summary', '1']), summaryExpense)
  assert.equal(await db.catches.count(), 3)
})

test('import conflict never overwrites a summary or reassigns its expenses', async () => {
  await seedLedger()
  const packet = historyScenario()
  packet.historicalTrips[0].fishingDate = manual.fishingDate
  const input = validateHistoryPackage(packet)
  const preview = await previewHistory(input)
  assert.equal(preview.rows[0].status, 'conflict')
  const before = await snapshot()
  await assert.rejects(() => applyHistory(input, preview, { trips: {}, reviews: {} }), /競合/)
  assert.deepEqual(await snapshot(), before)
  const [externalId] = input.trips.map(row => row.externalId)
  await applyHistory(input, preview, { trips: { [externalId]: 'separate' }, reviews: {} })
  assert.equal(await db.tripExpenses.get(['summary', externalId]), undefined)
  const collision = historyScenario()
  collision.historicalTrips[0].externalId = manual.externalId
  const next = validateHistoryPackage(collision)
  await assert.rejects(async () => applyHistory(next, await previewHistory(next), { trips: { '1': 'separate' }, reviews: {} }), /上書き/)
  assert.deepEqual(await db.tripExpenses.get(['summary', '1']), summaryExpense)
  assert.deepEqual(await db.historicalTrips.get('1'), manual)
  const spoofed = historyScenario()
  spoofed.historicalTrips[0].entryKind = 'manual'
  delete spoofed.historicalTrips[0].facilityIdCandidate
  assert.throws(() => validateHistoryPackage(spoofed), /手入力/)
})

test('detail deletion checks expense changes and keeps a same-looking summary ID intact', async () => {
  await seedLedger()
  const preview = await getTripDeletionSummary(1)
  assert.equal(preview.expense.amountYen, 1230)
  await db.tripExpenses.update(['detail', 1], { foodYen: 100 })
  const before = await snapshot()
  await assert.rejects(() => deleteFishingTrip(1, preview), /内容が変わり/)
  assert.deepEqual(await snapshot(), before)
  await deleteFishingTrip(1, await getTripDeletionSummary(1))
  assert.equal(await db.tripExpenses.get(['detail', 1]), undefined)
  assert.deepEqual(await db.tripExpenses.get(['summary', '1']), summaryExpense)
  assert.deepEqual(await db.historicalTrips.get('1'), manual)
})

test('v13 to v14 preserves every old store, index and record with new stores initially empty', async () => {
  assert.equal(Object.keys(ledgerV13Schema).length, 30)
  await db.delete()
  const legacy = new Dexie(db.name)
  legacy.version(13).stores(ledgerV13Schema)
  await legacy.open()
  const { trips, catches } = historyBackupScenario().data
  await legacy.table('trips').bulkAdd(trips.map(row => ({
    ...row, startedAt: new Date(row.startedAt), endedAt: new Date(row.endedAt),
  })))
  await legacy.table('catches').bulkAdd(catches.map(row => ({ ...row, caughtAt: new Date(row.caughtAt) })))
  await legacy.table('historicalTrips').bulkAdd(historyScenario().historicalTrips)
  for (const table of legacy.tables.filter(t => !['trips', 'catches', 'historicalTrips'].includes(t.name))) {
    const key = table.schema.primKey.keyPath
    const keyPaths = Array.isArray(key) ? key : [key]
    await table.add({
      ...Object.fromEntries(keyPaths.map(field => [field, field === 'tripId' ? 1 : field === 'timestamp' ? 1000 : table.schema.primKey.auto ? 99 : 'synthetic-id'])),
      payload: { marker: table.name },
    })
  }
  const saved = Object.fromEntries(await Promise.all(legacy.tables.map(async table => [table.name, await table.toArray()])))
  legacy.close()
  await db.open()
  assert.equal(db.verno, 14)
  assert.equal(db.tables.length, 33)
  for (const [name, rows] of Object.entries(saved)) {
    const table = db.table(name)
    assert.deepEqual(await table.toArray(), rows, name)
    assert.equal([table.schema.primKey.src, ...table.schema.indexes.map(index => index.src)].join(', '), ledgerV13Schema[name], name)
  }
  for (const name of ledgerTableNames) assert.equal(await db.table(name).count(), 0, name)
  const generated = await db.trips.add({ ...trips[0], id: undefined, startedAt: new Date(trips[0].startedAt) })
  assert.ok(generated > 2)
})
