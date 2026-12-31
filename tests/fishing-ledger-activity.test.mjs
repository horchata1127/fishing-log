import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { localTypeScript } from '../scripts/load-local-typescript.mjs'

const runtime = await localTypeScript()
const { ledgerActivities, ledgerYear, ledgerYen } = await runtime.load('src/utils/ledgerActivity.ts')
after(() => runtime.close())

const date = '2027-01-31'
const updatedAt = '2027-03-01T01:00:00.000Z'
const empty = { detail: [], summary: [], catches: [], expenses: [], purchases: [], facilities: [] }

test('activity joins expense parents by kind and groups the existing catch counts by parent date', () => {
  const rows = ledgerActivities({
    detail: [
      { id: 1, fishingDate: date, facilityId: 'pond' },
      { id: 2, fishingDate: '2026-12-31' },
      { id: 3, fishingDate: '2027-02-01' },
    ],
    summary: [
      { externalId: '1', entryKind: 'manual', fishingDate: date, catchCount: 3 },
      { externalId: 'imported', fishingDate: '2026-12-31', catchCount: 4 },
    ],
    catches: [{ tripId: 1 }, { tripId: 1, resultType: 'lost' }, { tripId: 3, resultType: 'catch' }],
    expenses: [
      { tripKind: 'summary', tripId: '1', confirmedAt: updatedAt, updatedAt },
      { tripKind: 'detail', tripId: 1, permitYen: 1200, updatedAt },
      { tripKind: 'detail', tripId: 3, transport: 'none', updatedAt },
    ],
    purchases: [{ id: 'b', purchaseDate: date, amountYen: 500 }, { id: 'a', purchaseDate: date, amountYen: 500 }],
    facilities: [{ id: 'pond', name: '合成釣り場' }],
  })
  assert.deepEqual(rows.map(row => row.key), ['detail:3', 'detail:1', 'gear:a', 'gear:b', 'summary:1', 'detail:2', 'summary:imported'])
  assert.equal(rows[1].facility, '合成釣り場')
  assert.deepEqual(rows.filter(row => row.kind !== 'gear').map(row => [row.expenseState, row.amount]), [
    ['入力途中', null], ['入力途中', 1200], ['確認済み', 0], ['未登録', null], ['未登録', null],
  ])
  const { annual, months } = ledgerYear(rows, '2027')
  assert.deepEqual(annual, { trips: 3, catches: 5, unconfirmed: 2, recordedExpenses: 3, tripYen: 1200, gearYen: 1000, totalYen: 2200 })
  assert.deepEqual(months[0], { trips: 2, catches: 4, unconfirmed: 1, recordedExpenses: 2, tripYen: 1200, gearYen: 1000, totalYen: 2200 })
  assert.deepEqual(months[1], { trips: 1, catches: 1, unconfirmed: 1, recordedExpenses: 1, tripYen: null, gearYen: null, totalYen: null })
  assert.equal(months.length, 12)
  const old = ledgerYear(rows, '2026').annual
  assert.equal(old.catches, 4)
  assert.equal(ledgerYen(old.totalYen), '未集計')
})

test('confirmed and entered zeroes contribute known amounts while overflow has no rounded total', () => {
  const rows = ledgerActivities({
    ...empty,
    summary: [
      { externalId: 'free', fishingDate: '2026-12-31', catchCount: 0 },
      { externalId: 'paid', fishingDate: date, catchCount: 0 },
      { externalId: 'draft-zero', fishingDate: '2027-03-01', catchCount: 0 },
    ],
    expenses: [
      { tripKind: 'summary', tripId: 'free', confirmedAt: updatedAt, updatedAt },
      { tripKind: 'summary', tripId: 'paid', permitYen: Number.MAX_SAFE_INTEGER, updatedAt },
      { tripKind: 'summary', tripId: 'draft-zero', foodYen: 0, updatedAt },
    ],
    purchases: [{ id: 'next-month', purchaseDate: '2027-02-01', amountYen: 1 }],
  })
  assert.equal(ledgerYear(rows, '2026').annual.totalYen, 0)
  const { annual, months } = ledgerYear(rows, '2027')
  assert.equal(annual.totalYen, 'overflow')
  assert.equal(ledgerYen(annual.totalYen), '集計範囲外')
  assert.equal(months[0].totalYen, Number.MAX_SAFE_INTEGER)
  assert.equal(months[1].totalYen, 1)
  assert.equal(months[2].totalYen, 0)
  assert.equal(months[2].unconfirmed, 1)
})
