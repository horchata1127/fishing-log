import {
  addYen, db, expenseFields, jstDay, tripExpenseTotal, validateGearPurchaseEvent, validateHistoricalTrip,
  validateTripExpense, type FishingTrip, type GearPurchaseEvent, type HistoricalTrip, type TripExpense, type TripExpenseKey,
} from '../db/database'
import { validateCalendarDate } from './calendarDate'
import { createTrip, tackleTables } from './tackleManagement'

export type ManualSummaryTrip = Extract<HistoricalTrip, { entryKind: 'manual' }>
export type ExpenseParent = FishingTrip | HistoricalTrip
export type ExpenseSnapshot = { key: TripExpenseKey; parent: ExpenseParent; expense?: TripExpense }
export const spendingTables = [db.trips, db.historicalTrips, db.tripExpenses, db.gearPurchaseEvents]

export function readWholeNumber(value: string, label: string): number {
  const amount = Number(value)
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(amount)) throw new Error(`${label}は0以上の安全な整数で入力してください。`)
  return amount
}

export function validateActualDay(date: string, now = new Date()) {
  validateCalendarDate(date)
  if (date > jstDay(now)) throw new Error('日本時間で今日以前の日付を入力してください。')
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const tripExpenseKey = (expense: TripExpense): TripExpenseKey =>
  expense.tripKind === 'detail' ? ['detail', expense.tripId] : ['summary', expense.tripId]

/** Must run inside the spending write transaction, including when moving a parent to another year. */
export async function assertAnnualSpending(date: string, amount: number, replaceExpense?: TripExpenseKey, replacePurchase?: string) {
  const year = date.slice(0, 4)
  const [trips, summary, expenses, purchases] = await Promise.all([
    db.trips.where('fishingDate').between(`${year}-01-01`, `${year}-12-31`, true, true).primaryKeys(),
    db.historicalTrips.where('fishingDate').between(`${year}-01-01`, `${year}-12-31`, true, true).primaryKeys(),
    db.tripExpenses.toArray(),
    db.gearPurchaseEvents.where('purchaseDate').between(`${year}-01-01`, `${year}-12-31`, true, true).toArray(),
  ])
  const detailIds = new Set(trips)
  const summaryIds = new Set(summary)
  let total = amount
  for (const expense of expenses) {
    if (expense.tripKind === replaceExpense?.[0] && expense.tripId === replaceExpense[1]) continue
    if (expense.tripKind === 'detail' ? detailIds.has(expense.tripId) : summaryIds.has(expense.tripId)) {
      total = addYen(total, tripExpenseTotal(expense))
    }
  }
  for (const purchase of purchases) if (purchase.id !== replacePurchase) total = addYen(total, purchase.amountYen)
}

async function readExpense(key: TripExpenseKey): Promise<ExpenseSnapshot> {
  const parent = key[0] === 'detail' ? await db.trips.get(key[1]) : await db.historicalTrips.get(key[1])
  if (!parent) throw new Error('費用を登録する釣行が見つかりません。')
  const plainKey: TripExpenseKey = key[0] === 'detail' ? ['detail', key[1]] : ['summary', key[1]]
  return { key: plainKey, parent, expense: await db.tripExpenses.get(plainKey) }
}

export function loadTripExpense(key: TripExpenseKey): Promise<ExpenseSnapshot> {
  return db.transaction('r', [db.trips, db.historicalTrips, db.tripExpenses], () => readExpense(key))
}

export async function saveTripExpense(expected: ExpenseSnapshot, expense: TripExpense, removalsConfirmed = false) {
  validateTripExpense(expense)
  if (!same(tripExpenseKey(expense), expected.key)) throw new Error('費用を登録する釣行が一致しません。')
  return db.transaction('rw', spendingTables, async () => {
    const current = await readExpense(expected.key)
    if (!same(current.parent, expected.parent) || !same(current.expense, expected.expense)) {
      throw new Error('釣行または費用が変更されました。開き直して確認してください。')
    }
    const previous = current.expense
    if (previous && expenseFields.some(field => previous[field] !== undefined && expense[field] === undefined) && !removalsConfirmed) {
      throw new Error('入力済み費用の削除を確認してください。')
    }
    if (previous?.confirmedAt && expense.confirmedAt === previous.confirmedAt &&
      (expense.transport !== previous.transport || expenseFields.some(field => expense[field] !== previous[field]))) {
      throw new Error('費用の変更後は再確認してください。')
    }
    await assertAnnualSpending(current.parent.fishingDate, tripExpenseTotal(expense), current.key)
    await db.tripExpenses.put(expense)
    return { ...current, expense }
  })
}

export async function saveGearPurchase(purchase: GearPurchaseEvent, expected?: GearPurchaseEvent) {
  validateGearPurchaseEvent(purchase)
  if (expected && expected.id !== purchase.id) throw new Error('購入IDが一致しません。')
  if (!expected || expected.purchaseDate !== purchase.purchaseDate) validateActualDay(purchase.purchaseDate)
  try {
    await db.transaction('rw', spendingTables, async () => {
      const current = await db.gearPurchaseEvents.get(purchase.id)
      if (same(current, purchase)) return
      if (!same(current, expected)) throw new Error('この購入IDの内容が変わりました。開き直して確認してください。')
      await assertAnnualSpending(purchase.purchaseDate, purchase.amountYen, undefined, purchase.id)
      if (expected) await db.gearPurchaseEvents.put(purchase)
      else await db.gearPurchaseEvents.add(purchase)
    })
  } catch (error) {
    // A retry with the original ID can identify a write whose acknowledgement was lost.
    const persisted = await db.gearPurchaseEvents.get(purchase.id).catch(() => undefined)
    if (!same(persisted, purchase)) throw error
  }
}

export async function deleteGearPurchase(expected: GearPurchaseEvent) {
  await db.transaction('rw', db.gearPurchaseEvents, async () => {
    if (!same(await db.gearPurchaseEvents.get(expected.id), expected)) throw new Error('購入が変更されました。開き直して確認してください。')
    await db.gearPurchaseEvents.delete(expected.id)
  })
}

export async function sameDayTrips(date: string, excludeSummary?: string) {
  return db.transaction('r', db.trips, db.historicalTrips, async () => {
    const [detail, summary] = await Promise.all([
      db.trips.where('fishingDate').equals(date).toArray(),
      db.historicalTrips.where('fishingDate').equals(date).toArray(),
    ])
    return [
      ...detail.map(row => ({ kind: '詳細', id: row.id!, name: row.fishingAreaName, style: row.fishingStyle })),
      ...summary.filter(row => row.externalId !== excludeSummary)
        .map(row => ({ kind: '集計', id: row.externalId, name: row.fishingAreaName, style: row.fishingStyle, count: row.catchCount })),
    ]
  })
}

export async function createRetrospectiveTrip(trip: FishingTrip, reviewedCandidates?: string, now = new Date()): Promise<number> {
  validateActualDay(trip.fishingDate, now)
  const end = trip.endedAt
  if (!end || !Number.isFinite(trip.startedAt.getTime()) || !Number.isFinite(end.getTime()) ||
    end < trip.startedAt || end > now ||
    trip.fishingDate < jstDay(trip.startedAt) || trip.fishingDate > jstDay(end)) {
    throw new Error('釣行日を含む、現在までの実際の開始・終了日時を入力してください。')
  }
  return db.transaction('rw', [db.trips, db.historicalTrips, ...tackleTables, db.facilities, db.zones], async () => {
    const candidates = await sameDayTrips(trip.fishingDate)
    if (candidates.length && JSON.stringify(candidates) !== reviewedCandidates) throw new Error('同日の記録を確認してください。')
    return createTrip(trip)
  })
}

export async function saveSummaryTrip(trip: ManualSummaryTrip, expected?: ManualSummaryTrip, reviewedCandidates?: string) {
  validateHistoricalTrip(trip)
  if (trip.entryKind !== 'manual' || expected && expected.externalId !== trip.externalId) throw new Error('手入力集計のIDが不正です。')
  if (!expected || trip.fishingDate !== expected.fishingDate) validateActualDay(trip.fishingDate)
  await db.transaction('rw', [...spendingTables, db.facilities], async () => {
    const current = await db.historicalTrips.get(trip.externalId)
    if (same(current, trip)) return
    if (!same(current, expected)) throw new Error('集計釣行が変更されました。開き直して確認してください。')
    if (trip.facilityId && !await db.facilities.get(trip.facilityId)) throw new Error('施設の参照先がありません。')
    if (!expected || expected.fishingDate !== trip.fishingDate) {
      const candidates = await sameDayTrips(trip.fishingDate, trip.externalId)
      if (candidates.length && JSON.stringify(candidates) !== reviewedCandidates) throw new Error('同日の記録を確認してください。')
      const key: TripExpenseKey = ['summary', trip.externalId]
      const expense = expected && await db.tripExpenses.get(key)
      if (expense) await assertAnnualSpending(trip.fishingDate, tripExpenseTotal(expense), key)
    }
    if (expected) await db.historicalTrips.put(trip)
    else await db.historicalTrips.add(trip)
  })
}

export async function deleteSummaryTrip(expected: ExpenseSnapshot) {
  if (expected.key[0] !== 'summary') throw new Error('集計釣行を指定してください。')
  await db.transaction('rw', [db.trips, db.historicalTrips, db.tripExpenses], async () => {
    const current = await readExpense(expected.key)
    if (!('entryKind' in current.parent) || current.parent.entryKind !== 'manual') throw new Error('手入力の集計釣行を指定してください。')
    if (!same(current.parent, expected.parent) || !same(current.expense, expected.expense)) {
      throw new Error('確認後に釣行または費用が変更されました。')
    }
    await db.tripExpenses.delete(expected.key)
    await db.historicalTrips.delete(expected.key[1] as string)
  })
}
