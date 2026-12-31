<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { liveQuery } from 'dexie'
import { db, jstDay, type BudgetSettings, type FishingTrip, type TripExpenseKey } from '../db/database'
import { ledgerActivities, ledgerYear, ledgerYen, loadLedgerSnapshot, type LedgerActivity } from '../utils/ledgerActivity'
import { budgetBalances, budgetStartYear, effectiveBudget, ensureBudgetSettings } from '../utils/ledgerBudget'

const selectedYear = defineModel<string>('year')
const emit = defineEmits<{
  openTrip: [trip: FishingTrip]
  expense: [key: TripExpenseKey]
  openRecord: [kind: 'gear' | 'summary', id: string]
  openImported: [id: string]
  openBudget: [year: number]
}>()

const rows = shallowRef<LedgerActivity[]>()
const budgets = shallowRef<BudgetSettings[]>()
const day = ref(jstDay(new Date()))
const error = ref('')
const budgetError = ref('')
function updateDay() { day.value = jstDay(new Date()) }
const subscription = liveQuery(async () => ledgerActivities(await loadLedgerSnapshot())).subscribe({
  next: activities => { updateDay(); rows.value = activities },
  error: () => { error.value = '活動の読み込みに失敗しました。画面を開き直してください。' },
})
const budgetSubscription = liveQuery(() => db.budgetSettings.toArray()).subscribe({
  next: settings => { budgets.value = settings },
  error: () => { budgetError.value = '予算設定を読み込めませんでした。画面を開き直してください。' },
})
let dayTimer: number
onMounted(() => {
  dayTimer = window.setInterval(updateDay, 30_000)
  window.addEventListener('focus', updateDay)
})
onUnmounted(() => {
  subscription.unsubscribe()
  budgetSubscription.unsubscribe()
  window.clearInterval(dayTimer)
  window.removeEventListener('focus', updateDay)
})

const recordedYears = computed(() => [...new Set(rows.value?.map(row => row.date.slice(0, 4)))])
const currentYear = computed(() => day.value.slice(0, 4))
const nextYear = computed(() => String(Math.min(Number(currentYear.value) + 1, 9999)))
const years = computed(() => [...new Set([
  ...recordedYears.value, ...(budgets.value ?? []).map(row => String(row.year)),
  currentYear.value, nextYear.value, ...(selectedYear.value ? [selectedYear.value] : []),
])].sort().reverse())
const year = computed({
  get: () => selectedYear.value ?? currentYear.value,
  set: value => { selectedYear.value = value },
})
const report = computed(() => ledgerYear(rows.value ?? [], year.value))
function spendingLabel({ totalYen, trips }: ReturnType<typeof ledgerYear>['annual']) {
  return ledgerYen(totalYen, trips === 0 ? '0円' : '未集計')
}

const budget = computed(() => budgets.value && effectiveBudget(budgets.value, Number(year.value)))
const budgetMonthNumber = computed(() => year.value > currentYear.value ? 1 : Number(day.value.slice(5, 7)))
const balances = computed(() => {
  if (!budget.value || !rows.value) return
  try { return budgetBalances(budget.value.annualBudgetYen, report.value.months.map(month => month.totalYen)) }
  catch { return undefined }
})
const budgetMonth = computed(() => balances.value?.months[budgetMonthNumber.value - 1])
const consumption = computed(() => budget.value?.annualBudgetYen && balances.value
  ? new Intl.NumberFormat('ja-JP', { style: 'percent', maximumFractionDigits: 1 }).format(balances.value.annualSpending / budget.value.annualBudgetYen)
  : '—')
watch([budgets, currentYear], async ([settings, current]) => {
  const numericYear = Number(current)
  if (!settings || numericYear < budgetStartYear || settings.some(row => row.year === numericYear)) return
  try { await ensureBudgetSettings(numericYear); budgetError.value = '' }
  catch { budgetError.value = '年度予算を初期化できませんでした。画面を開き直してください。' }
})
const pageSize = 12
const visibleCount = ref(pageSize)
const visibleActivities = computed(() => report.value.activities.slice(0, visibleCount.value))
const activeTrips = computed(() => {
  const visibleKeys = new Set(visibleActivities.value.map(row => row.key))
  return (rows.value ?? []).flatMap(row =>
    row.kind === 'detail' && !row.trip.endedAt && !visibleKeys.has(row.key) ? [row] : [],
  )
})
watch(year, () => { visibleCount.value = pageSize })

const styles: Record<string, string> = {
  AREA_TROUT: 'エリアトラウト', CHUBBING: 'チャビング', NATIVE_TROUT: 'ネイティブトラウト', BASS: 'バス', OTHER: 'その他',
}
</script>

<template>
  <section class="ledger-card annual" aria-labelledby="annual-title">
    <div class="annual-heading">
      <h2 id="annual-title">年間実績</h2>
      <label class="year-select">年度
        <select v-model="year" :disabled="!rows || !!error">
          <option v-for="option in years" :key="option" :value="option">{{ option }}年度</option>
        </select>
      </label>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="!rows" role="status">活動を読み込んでいます…</p>
    <template v-else>
      <dl class="annual-metrics">
        <div><dt>総釣果数</dt><dd data-testid="ledger-annual-catches">{{ report.annual.catches.toLocaleString('ja-JP') }}匹</dd></div>
        <div><dt>総支出</dt><dd data-testid="ledger-annual-spending">{{ spendingLabel(report.annual) }}</dd></div>
      </dl>
      <p class="annual-detail">釣行 {{ report.annual.trips }}回<span v-if="budget"> / 目標 {{ budget.annualTripGoal }}回</span> <span v-if="report.annual.unconfirmed">・ 費用未確認 {{ report.annual.unconfirmed }}件</span></p>
      <p v-if="report.annual.unconfirmed" class="partial">
        部分集計（釣行費用 {{ report.annual.recordedExpenses }}/{{ report.annual.trips }}件登録済み）
      </p>
      <p v-if="budgetError && Number(year) >= budgetStartYear" role="alert">{{ budgetError }}</p>
      <div v-if="budget" class="budget-overview" aria-label="予算実績" role="group">
        <dl class="budget-values">
          <div><dt>年間予算</dt><dd>{{ ledgerYen(budget.annualBudgetYen) }}</dd></div>
          <div><dt>年間残高</dt><dd data-testid="ledger-budget-annual">{{ balances ? ledgerYen(balances.annualRemaining) : '集計範囲外' }}</dd></div>
          <div><dt>予算消化率</dt><dd>{{ consumption }}</dd></div>
        </dl>
        <p v-if="report.annual.unconfirmed" class="partial">残高は登録済み支出に基づく暫定値です。</p>
        <div class="budget-actions">
          <details v-if="budgetMonth" class="month-budget">
            <summary>{{ budgetMonthNumber }}月の残高 <strong data-testid="ledger-budget-month">{{ ledgerYen(budgetMonth.remaining) }}</strong></summary>
            <dl class="budget-values">
              <div><dt>基本配分</dt><dd>{{ ledgerYen(budgetMonth.allocation) }}</dd></div>
              <div><dt>{{ budgetMonth.carry < 0 ? '前借り反映額' : '前月繰越' }}</dt><dd>{{ ledgerYen(budgetMonth.carry) }}</dd></div>
              <div><dt>当月実績支出</dt><dd>{{ ledgerYen(budgetMonth.spending) }}</dd></div>
            </dl>
          </details>
          <button type="button" class="row-action" @click="emit('openBudget', budget.year)">予算設定・変更履歴</button>
        </div>
      </div>
    </template>
  </section>

  <section v-if="activeTrips.length" class="ledger-card active-trips" aria-label="進行中の釣行">
    <h2>進行中の釣行</h2>
    <button v-for="row in activeTrips" :key="row.key" type="button" @click="emit('openTrip', row.trip)">
      再開する <strong>{{ row.trip.fishingAreaName }}</strong> <time :datetime="row.date">{{ row.date.replaceAll('-', '/') }}</time>
    </button>
  </section>

  <slot />

  <details v-if="rows && !error" class="ledger-card monthly">
    <summary>月間実績</summary>
    <table aria-label="月間実績">
      <thead><tr><th scope="col">月</th><th scope="col">釣行</th><th scope="col">釣果</th><th scope="col">釣行費用</th><th scope="col">釣具購入費</th><th scope="col">総支出</th></tr></thead>
      <tbody>
        <tr v-for="(month, index) in report.months" :key="index">
          <th scope="row">{{ index + 1 }}月</th>
          <td>{{ month.trips }}回</td><td>{{ month.catches.toLocaleString('ja-JP') }}匹</td>
          <td>{{ ledgerYen(month.tripYen, '—') }}</td><td>{{ ledgerYen(month.gearYen, '—') }}</td>
          <td>{{ spendingLabel(month) }}<small v-if="month.unconfirmed" class="partial">部分集計<br>未確認 {{ month.unconfirmed }}件</small></td>
        </tr>
      </tbody>
    </table>
  </details>

  <section v-if="rows && !error" class="ledger-card activity" aria-labelledby="activity-title">
    <h2 id="activity-title">活動タイムライン</h2>
    <p v-if="!report.activities.length">この年度の活動記録はありません。</p>
    <article v-for="row in visibleActivities" :key="row.key" class="activity-row" :data-activity-key="row.key">
      <template v-if="row.kind === 'gear'">
        <div class="row-line">
          <div>
            <h3>釣具購入</h3>
            <time :datetime="row.date">{{ row.date.replaceAll('-', '/') }}</time>
          </div>
          <strong>{{ ledgerYen(row.purchase.amountYen) }}</strong>
        </div>
        <p v-if="row.purchase.memo" class="purchase-memo">{{ row.purchase.memo }}</p>
        <button type="button" class="row-action" @click="emit('openRecord', 'gear', row.purchase.id)">購入を編集</button>
      </template>
      <template v-else>
        <button v-if="row.kind === 'detail'" type="button" class="trip-row row-line" :data-trip-id="row.trip.id" @click="emit('openTrip', row.trip)">
          <span class="trip-info">
            <strong>{{ row.trip.fishingAreaName }}</strong>
            <time :datetime="row.date">{{ row.date.replaceAll('-', '/') }}</time>
            <small>{{ row.trip.endedAt ? '詳細釣行' : '進行中' }} ・ {{ styles[row.trip.fishingStyle ?? 'AREA_TROUT'] }}</small>
          </span>
          <strong class="trip-catch-count" :aria-label="`キャッチ ${row.count}匹`">{{ row.count.toLocaleString('ja-JP') }}匹</strong>
        </button>
        <div v-else class="row-line">
          <div>
            <h3>{{ row.facility }}</h3>
            <time :datetime="row.date">{{ row.date.replaceAll('-', '/') }}</time>
            <small>集計釣行 ・ {{ row.trip.entryKind === 'manual' ? '手入力' : '旧記録' }}</small>
          </div>
          <strong class="trip-catch-count">{{ row.count.toLocaleString('ja-JP') }}匹</strong>
        </div>
        <div class="row-actions">
          <p>費用 {{ row.expenseState === '未登録' ? '未登録' : `${ledgerYen(row.amount, '金額未入力')}（${row.expenseState}）` }}</p>
          <button type="button" class="row-action" @click="emit('expense', row.expenseKey)">釣行費用</button>
          <button v-if="row.kind === 'summary' && row.trip.entryKind === 'manual'" type="button" class="row-action" @click="emit('openRecord', 'summary', row.trip.externalId)">集計釣行を編集</button>
          <button v-else-if="row.kind === 'summary'" type="button" class="row-action" @click="emit('openImported', row.trip.externalId)">旧釣行を開く</button>
        </div>
      </template>
    </article>
    <button v-if="report.activities.length > visibleCount" type="button" class="row-action more" @click="visibleCount += pageSize">もっと見る</button>
  </section>
</template>

<style scoped>
.ledger-card { margin-bottom: 12px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: #fff; }
h2 { margin: 0 0 8px; font-size: 1.125rem; }
.annual-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.annual-heading h2 { margin: 0; }
.year-select { display: flex; align-items: center; gap: 8px; font-weight: 700; }
.year-select select, button { min-height: 44px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 10px; background: #fff; color: var(--text); font: inherit; }
.annual-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 12px 0 8px; }
.annual-metrics > div { padding: 10px; border-radius: 12px; background: #eef7f3; overflow-wrap: anywhere; }
.annual-metrics dt { color: var(--text-muted); font-size: .875rem; font-weight: 700; }
.annual-metrics dd { margin: 0; color: #13795b; font-size: clamp(1.25rem, 4.5vw, 1.75rem); font-weight: 800; font-variant-numeric: tabular-nums; }
.annual-detail, .partial { font-size: .875rem; }
.partial { color: #865716; }
.budget-overview { margin-top: 10px; padding-top: 8px; border-top: 1px solid #edf0f2; }
.budget-values { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin: 0 0 4px; overflow-wrap: anywhere; }
.budget-values dt { color: var(--text-muted); font-size: .75rem; }
.budget-values dd { margin: 0; font-size: .9rem; font-weight: 700; }
.budget-actions { display: flex; flex-wrap: wrap; align-items: start; justify-content: space-between; gap: 4px 8px; margin-top: 4px; }
.month-budget { flex: 1 1 10rem; }
@media (max-width: 480px) {
  .month-budget[open] { flex-basis: 100%; }
}
.month-budget summary { min-height: 44px; padding: 10px 0; cursor: pointer; font-size: .875rem; }
.month-budget strong { margin-left: 4px; }
.active-trips button { display: block; width: 100%; margin-top: 6px; text-align: left; overflow-wrap: anywhere; }
.monthly summary { display: list-item; min-height: 44px; padding: 10px 0; cursor: pointer; font-weight: 700; }
.monthly { padding-block: 4px; }
.monthly table { width: 100%; margin: 4px 0 8px; border-collapse: collapse; font-size: .8125rem; table-layout: fixed; overflow-wrap: anywhere; }
.monthly :is(th, td) { padding: 6px 3px; text-align: right; vertical-align: top; border-bottom: 1px solid var(--border); }
.monthly th:first-child { width: 2.125rem; text-align: left; white-space: nowrap; }
.monthly th:nth-child(2), .monthly th:nth-child(3) { width: 13%; }
.monthly .partial { display: block; font-size: .75rem; }
.activity-row { padding: 12px 0; border-top: 1px solid #edf0f2; overflow-wrap: anywhere; }
.activity-row:last-of-type { padding-bottom: 0; }
.row-line { display: flex; width: 100%; justify-content: space-between; align-items: center; gap: 8px; text-align: left; }
.row-line h3 { margin: 0; font-size: 1rem; }
time, .row-line small { display: block; color: var(--text-muted); font-size: .8125rem; }
.trip-row { padding: 0 8px; border-color: #cce1d8; background: #f4faf7; }
.trip-info { min-width: 0; padding: 6px 0; overflow-wrap: anywhere; }
.trip-catch-count { flex-shrink: 0; color: #13795b; font-size: 1.125rem; font-variant-numeric: tabular-nums; }
.row-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 6px; font-size: .875rem; }
.row-actions p { flex: 1 1 10rem; }
.row-action { color: #13795b; font-size: .875rem; font-weight: 700; }
.purchase-memo { margin: 4px 0; white-space: pre-wrap; }
.more { width: 100%; margin-top: 12px; }
button { cursor: pointer; }
</style>
