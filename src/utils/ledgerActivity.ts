import {
  addYen, db, expenseFields, tripExpenseTotal,
  type CatchRecord, type FishingTrip, type GearPurchaseEvent, type HistoricalTrip, type TripExpense, type TripExpenseKey,
} from '../db/database'
import { analysisTrips, type AnalysisTrip } from './annualAnalysis'

type Amount = number | null | 'overflow'
type TripActivity = AnalysisTrip & {
  expenseKey: TripExpenseKey
  expenseState: '未登録' | '入力途中' | '確認済み'
  amount: Amount
} & (
  { kind: 'detail'; trip: FishingTrip } |
  { kind: 'summary'; trip: HistoricalTrip }
)
type PurchaseActivity = { kind: 'gear'; key: string; date: string; purchase: GearPurchaseEvent }
export type LedgerActivity = TripActivity | PurchaseActivity

interface LedgerSnapshot {
  detail: FishingTrip[]
  summary: HistoricalTrip[]
  catches: CatchRecord[]
  expenses: TripExpense[]
  purchases: GearPurchaseEvent[]
  facilities: { id: string; name: string }[]
}

export function loadLedgerSnapshot(): Promise<LedgerSnapshot> {
  const { trips, historicalTrips, catches, tripExpenses, gearPurchaseEvents, facilities } = db
  return db.transaction('r', [trips, historicalTrips, catches, tripExpenses, gearPurchaseEvents, facilities], async () => {
    const [detail, summary, records, expenses, purchases, places] = await Promise.all([
      trips.toArray(), historicalTrips.toArray(), catches.toArray(), tripExpenses.toArray(),
      gearPurchaseEvents.toArray(), facilities.toArray(),
    ])
    return {
      detail, summary, catches: records, expenses, purchases,
      facilities: places.flatMap(place => typeof place.name === 'string' ? [{ id: place.id, name: place.name }] : []),
    }
  })
}

function expenseAmount(expense: TripExpense | undefined): Amount {
  if (!expense || (!expense.confirmedAt && !expenseFields.some(field => expense[field] !== undefined))) return null
  try { return tripExpenseTotal(expense) }
  catch { return 'overflow' }
}

function safeSum(total: Amount, amount: Amount): Amount {
  if (total === 'overflow' || amount === 'overflow') return 'overflow'
  if (amount === null) return total
  try { return addYen(total ?? 0, amount) }
  catch { return 'overflow' }
}

export function ledgerActivities(snapshot: LedgerSnapshot): LedgerActivity[] {
  const { detail, summary, catches, expenses, purchases, facilities } = snapshot
  const expensesByKey = new Map(expenses.map(row => [`${row.tripKind}:${row.tripId}`, row]))
  const detailById = new Map(detail.map(trip => [trip.id, trip]))
  const summaryById = new Map(summary.map(trip => [trip.externalId, trip]))
  const rows: LedgerActivity[] = purchases.map(purchase => ({
    kind: 'gear', key: `gear:${purchase.id}`, date: purchase.purchaseDate, purchase,
  }))

  for (const row of analysisTrips(detail, summary, catches, facilities)) {
    const expense = expensesByKey.get(row.key)
    const expenseState = expense?.confirmedAt ? '確認済み' : expense ? '入力途中' : '未登録'
    const activity = { ...row, expenseState, amount: expenseAmount(expense) } as const
    if (row.granularity === 'detail') {
      const trip = detailById.get(row.detailId)
      if (trip?.id !== undefined) rows.push({ ...activity, kind: 'detail', trip, expenseKey: ['detail', trip.id] })
    } else {
      const trip = row.externalId === undefined ? undefined : summaryById.get(row.externalId)
      if (trip) rows.push({ ...activity, kind: 'summary', trip, expenseKey: ['summary', trip.externalId] })
    }
  }

  // Compare the complete kind-prefixed key, including IDs that collate equally in the current locale.
  return rows.sort((a, b) => b.date.localeCompare(a.date) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

function emptyTotals() {
  return { trips: 0, catches: 0, unconfirmed: 0, recordedExpenses: 0, tripYen: null as Amount, gearYen: null as Amount }
}

function include(totals: ReturnType<typeof emptyTotals>, row: LedgerActivity) {
  if (row.kind === 'gear') {
    totals.gearYen = safeSum(totals.gearYen, row.purchase.amountYen)
    return
  }
  totals.trips++
  totals.catches += row.count
  if (row.expenseState !== '確認済み') totals.unconfirmed++
  if (row.expenseState !== '未登録') totals.recordedExpenses++
  totals.tripYen = safeSum(totals.tripYen, row.amount)
}

function withTotal(totals: ReturnType<typeof emptyTotals>) {
  return { ...totals, totalYen: safeSum(totals.tripYen, totals.gearYen) }
}

export function ledgerYear(activities: LedgerActivity[], year: string) {
  const yearRows = activities.filter(row => row.date.slice(0, 4) === year)
  const annual = emptyTotals()
  const months = Array.from({ length: 12 }, emptyTotals)
  for (const row of yearRows) {
    include(annual, row)
    const month = months[Number(row.date.slice(5, 7)) - 1]
    if (month) include(month, row)
  }
  return { activities: yearRows, annual: withTotal(annual), months: months.map(withTotal) }
}

export function ledgerYen(amount: Amount, unavailable = '未集計'): string {
  if (amount === null) return unavailable
  if (amount === 'overflow') return '集計範囲外'
  return `${amount.toLocaleString('ja-JP')}円`
}
