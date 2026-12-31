import {
  addYen, db, jstDay, tripExpenseTotal, validateBudgetSettings,
  type BudgetSettings, type FishingTrip, type GearPurchaseEvent, type HistoricalTrip, type TripExpense, type TripExpenseKey,
} from '../db/database'
import { validateCalendarDate } from './calendarDate'
import { spendingTables } from './ledgerRecords'
import { tackleTables, validateTripCreation } from './tackleManagement'

export const budgetStartYear = 2027
const firstBudgetDay = '2027-01-01'
const initialBudget = { annualBudgetYen: 540_000, annualTripGoal: 30 }

export function effectiveBudget(rows: BudgetSettings[], year: number): BudgetSettings | undefined {
  if (year < budgetStartYear) return
  const existing = rows.find(row => row.year === year)
  if (existing) return existing
  const previous = rows.reduce<BudgetSettings | undefined>((latest, row) =>
    row.year < year && (!latest || row.year > latest.year) ? row : latest, undefined)
  return { year, annualBudgetYen: previous?.annualBudgetYen ?? initialBudget.annualBudgetYen,
    annualTripGoal: previous?.annualTripGoal ?? initialBudget.annualTripGoal, changes: [] }
}

async function initializeBudget(rows: BudgetSettings[], year: number) {
  const settings = effectiveBudget(rows, year)
  if (!settings) throw new Error('予算管理は2027年度から利用できます。')
  validateBudgetSettings(settings)
  if (!rows.some(row => row.year === budgetStartYear)) {
    await db.budgetSettings.add({ year: budgetStartYear, ...initialBudget, changes: [] })
  }
  if (year !== budgetStartYear && !rows.some(row => row.year === year)) {
    await db.budgetSettings.add(settings)
  }
  return settings
}

export function ensureBudgetSettings(year: number) {
  return db.transaction('rw', db.budgetSettings, async () => initializeBudget(await db.budgetSettings.toArray(), year))
}

export async function saveBudgetSettings(expected: BudgetSettings, annualBudgetYen: number, annualTripGoal: number, reason: string) {
  return db.transaction('rw', db.budgetSettings, async () => {
    const current = await db.budgetSettings.get(expected.year)
    if (!current || JSON.stringify(current) !== JSON.stringify(expected)) {
      throw new Error('別の画面で予算設定が変更されました。開き直して確認してください。')
    }
    const changes = [...current.changes]
    if (annualBudgetYen !== current.annualBudgetYen) {
      const note = reason.trim()
      if (!note) throw new Error('年間予算を変更する理由を入力してください。')
      const lastChange = changes.at(-1)?.changedAt
      const changedAt = new Date(Math.max(Date.now(), lastChange ? Date.parse(lastChange) + 1 : 0)).toISOString()
      changes.push({ beforeYen: current.annualBudgetYen, afterYen: annualBudgetYen, changedAt, reason: note })
    }
    const settings = { ...current, annualBudgetYen, annualTripGoal, changes }
    validateBudgetSettings(settings)
    await db.budgetSettings.put(settings)
    return settings
  })
}

export function budgetBalances(annualBudgetYen: number, monthlySpending: (number | null | 'overflow')[]) {
  addYen(0, annualBudgetYen)
  const base = Math.floor(annualBudgetYen / 12), remainder = annualBudgetYen % 12
  let allocated = 0, spent = 0
  const months = Array.from({ length: 12 }, (_, index) => {
    const allocation = base + Number(index < remainder)
    const carry = allocated - spent
    const spending = monthlySpending[index] ?? 0
    if (spending === 'overflow') throw new Error('支出が集計範囲を超えています。')
    allocated = addYen(allocated, allocation)
    spent = addYen(spent, spending)
    return { allocation, carry, spending, remaining: allocated - spent }
  })
  return { months, annualSpending: spent, annualRemaining: annualBudgetYen - spent }
}

type ExpenseDue = { key: TripExpenseKey; date: string; name: string; state: '未登録' | '入力途中' }
export type StartDecision =
  | { kind: 'unconfirmed'; due: ExpenseDue[] }
  | { kind: 'annual'; year: number; annualRemaining: number }
  | { kind: 'active'; trip: FishingTrip }
  | { kind: 'borrow'; day: string; annualRemaining: number; monthlyRemaining: number; approval: string }

interface SpendingSnapshot {
  detail: FishingTrip[]
  summary: HistoricalTrip[]
  expenses: TripExpense[]
  purchases: GearPurchaseEvent[]
}

function spendingState({ detail, summary, expenses, purchases }: SpendingSnapshot, today: string) {
  const expensesByKey = new Map(expenses.map(row => [`${row.tripKind}:${row.tripId}`, row]))
  const due: ExpenseDue[] = []
  const monthly = Array<number>(12).fill(0)
  const year = today.slice(0, 4)
  function add(date: string, amount: number) {
    if (date.slice(0, 4) !== year) return
    validateCalendarDate(date)
    const index = Number(date.slice(5, 7)) - 1
    monthly[index] = addYen(monthly[index]!, amount)
  }
  function include(key: TripExpenseKey, date: string, name: string, ended: boolean) {
    const expense = expensesByKey.get(`${key[0]}:${key[1]}`)
    if (!expense?.confirmedAt && ended && date >= firstBudgetDay && date <= today) {
      due.push({ key, date, name, state: expense ? '入力途中' : '未登録' })
    }
    if (expense && date.slice(0, 4) === year) add(date, tripExpenseTotal(expense))
  }
  for (const trip of detail) {
    if (trip.id !== undefined) include(['detail', trip.id], trip.fishingDate, trip.fishingAreaName, !!trip.endedAt)
  }
  for (const trip of summary) include(['summary', trip.externalId], trip.fishingDate, trip.fishingAreaName ?? '釣り場未設定', true)
  for (const purchase of purchases) add(purchase.purchaseDate, purchase.amountYen)
  return { due: due.sort((a, b) => b.date.localeCompare(a.date)), monthly }
}

export async function startBudgetedTrip(draft: FishingTrip, approval?: string, clock = () => new Date()):
Promise<{ kind: 'started'; trip: FishingTrip } | StartDecision> {
  return db.transaction('rw', [...spendingTables, db.budgetSettings, ...tackleTables, db.facilities, db.zones], async () => {
    await validateTripCreation(draft)
    const [detail, summary, expenses, purchases, budgets] = await Promise.all([
      db.trips.toArray(), db.historicalTrips.toArray(), db.tripExpenses.toArray(),
      db.gearPurchaseEvents.toArray(), db.budgetSettings.toArray(),
    ])
    const today = jstDay(clock())
    const year = Number(today.slice(0, 4))
    const active = detail.find(trip => !trip.endedAt)
    if (year >= budgetStartYear) {
      const { due, monthly } = spendingState({ detail, summary, expenses, purchases }, today)
      if (due.length) return { kind: 'unconfirmed', due }
      const settings = await initializeBudget(budgets, year)
      const balances = budgetBalances(settings.annualBudgetYen, monthly)
      if (balances.annualRemaining <= 0) return { kind: 'annual', year, annualRemaining: balances.annualRemaining }
      if (active) return { kind: 'active', trip: active }
      const month = balances.months[Number(today.slice(5, 7)) - 1]!
      if (month.remaining <= 0) {
        const latest = JSON.stringify([today, settings, monthly, month.remaining])
        if (approval !== latest) return { kind: 'borrow', day: today, monthlyRemaining: month.remaining,
          annualRemaining: balances.annualRemaining, approval: latest }
      }
    } else if (active) return { kind: 'active', trip: active }

    const startedAt = clock()
    if (jstDay(startedAt) !== today) throw new Error('日本時間の日付が変わりました。開始操作をやり直してください。')
    const trip = { ...draft, startedAt, fishingDate: year >= budgetStartYear ? today : draft.fishingDate }
    validateCalendarDate(trip.fishingDate)
    const id = await db.trips.add(trip)
    if (id === undefined) throw new Error('釣行を保存できませんでした。')
    return { kind: 'started', trip: { ...trip, id } }
  })
}
