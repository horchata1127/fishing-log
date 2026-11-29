import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test, after } from 'node:test'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const directory = await mkdtemp(join(tmpdir(), 'fishing-rc49-'))
const paths = Object.fromEntries(['database', 'analysis', 'fixture'].map(name => [name, join(directory, `${name}.mjs`)]))
for (const [name, source] of Object.entries({ database: 'src/db/database.ts', analysis: 'src/utils/tripVisualAnalysis.ts', fixture: 'tests/rc49Fixture.ts' })) {
  const code = ts.transpileModule(await readFile(source, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText
    .replace("'dexie'", JSON.stringify(import.meta.resolve('dexie')))
    .replace("'../db/database'", JSON.stringify(pathToFileURL(paths.database).href))
  await writeFile(paths[name], code)
}
const { buildTripVisualAnalysis: build, successRateLabel, visibleAnalysisCount, analysisFishIcons } = await import(pathToFileURL(paths.analysis).href)
const { rc49Fixture } = await import(pathToFileURL(paths.fixture).href)
after(async () => { await rm(directory, { recursive: true, force: true }) })
const bucket = (buckets, key) => buckets.find(row => row.key === key)

test('trip19 matches supplied expectations, scopes mixed trips, keeps legacy catches and is read-only', () => {
  const rows = rc49Fixture().data.catches, before = structuredClone(rows), a = build(19, rows)
  assert.equal(a.catchCount, 13); assert.equal(a.lostCount, 7); assert.equal(a.successRate, 0.65)
  assert.equal(successRateLabel(a.successRate), '65%')
  assert.deepEqual(a.ranges.map(({ catches, lost }) => [catches, lost]), [[0, 0], [11, 6], [1, 0], [1, 0], [0, 0], [0, 1], [0, 0]])
  assert.deepEqual(a.distances.map(({ lost }) => lost), [7, 0, 0, 0, 0])
  assert.deepEqual(rows, before)
  assert.equal(build(undefined, rows).total, 0)
})

test('trip15 has eleven catches and six lost all upper, five near and one offshore', () => {
  const a = build(15, rc49Fixture().data.catches)
  assert.equal(a.catchCount, 11); assert.equal(a.lostCount, 6)
  assert.equal(a.successRate, 11 / 17)
  assert.equal(successRateLabel(a.successRate), '64.7%')
  assert.deepEqual(bucket(a.ranges, '上層'), { key: '上層', label: '上層', catches: 11, lost: 6 })
  assert.deepEqual(a.distances.map(({ lost }) => lost), [1, 5, 0, 0, 0])
})

test('empty, catch-only and lost-only ratios have no division by zero', () => {
  assert.equal(build(1, []).successRate, null); assert.equal(successRateLabel(null), '—')
  assert.equal(build(1, [{ tripId: 1 }]).successRate, 1)
  assert.equal(build(1, [{ tripId: 1, resultType: 'lost' }]).successRate, 0)
  assert.equal(successRateLabel(1), '100%'); assert.equal(successRateLabel(0), '0%')
})

test('unknown categories stay outside bands, landing is retained, unknown results follow isCatch', () => {
  const a = build(1, [
    { tripId: 1 }, { tripId: 1, rangeLevel: '' }, { tripId: 1, rangeLevel: '  ', resultType: 'future' },
    { tripId: 1, rangeLevel: '深さ3m', resultType: 'lost', lostDistance: 'other' },
    { tripId: 1, rangeLevel: '表層', resultType: 'lost' },
    { tripId: 1, rangeLevel: 'ボトム', resultType: 'lost', lostDistance: 'landing' },
    { tripId: 1, resultType: 'lost', lostDistance: 'unset' },
  ])
  assert.equal(a.catchCount, 3); assert.equal(a.lostCount, 4)
  assert.equal(bucket(a.ranges, 'unset').catches, 3)
  assert.equal(bucket(a.ranges, 'unknown').lost, 1)
  assert.equal(bucket(a.distances, 'unset').lost, 1)
  assert.equal(bucket(a.distances, 'unknown').lost, 2)
  assert.equal(bucket(a.distances, 'landing').lost, 1)
})

test('three filters and bounded fish symbols preserve exact large totals', () => {
  const rows = Array.from({ length: 10000 }, (_, n) => ({ tripId: 1, rangeLevel: '上層', resultType: n < 6500 ? 'catch' : 'lost', lostDistance: 'offshore' }))
  const a = build(1, rows), upper = bucket(a.ranges, '上層')
  assert.equal(a.total, 10000); assert.equal(a.successRate, 0.65)
  assert.deepEqual(visibleAnalysisCount(upper, 'all'), { catches: 6500, lost: 3500 })
  assert.deepEqual(analysisFishIcons(upper), { catches: 12, lost: 12, extraCatches: 6488, extraLost: 3488 })
  assert.deepEqual(analysisFishIcons(upper, 'catch'), { catches: 12, lost: 0, extraCatches: 6488, extraLost: 0 })
  assert.deepEqual(analysisFishIcons(upper, 'lost'), { catches: 0, lost: 12, extraCatches: 0, extraLost: 3488 })
})

test('rebuilding after registration, editing, deletion and replacement does not retain old counts', () => {
  const rows = [{ tripId: 1, rangeLevel: '上層' }]
  assert.equal(build(1, rows).catchCount, 1)
  rows.push({ tripId: 1, rangeLevel: '中層' })
  assert.equal(build(1, rows).catchCount, 2)
  rows[1] = { tripId: 1, resultType: 'lost', rangeLevel: '下層', lostDistance: 'near' }
  assert.equal(build(1, rows).catchCount, 1); assert.equal(bucket(build(1, rows).distances, 'near').lost, 1)
  rows.pop(); assert.equal(build(1, rows).lostCount, 0)
  assert.equal(build(19, rc49Fixture().data.catches).catchCount, 13)
})
