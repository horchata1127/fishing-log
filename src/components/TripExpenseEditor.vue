<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { expenseFields, tripExpenseTotal, type TripExpense, type TripExpenseKey } from '../db/database'
import { loadTripExpense, readWholeNumber, saveTripExpense, type ExpenseSnapshot } from '../utils/ledgerRecords'

const props = defineProps<{ tripKey: TripExpenseKey }>()
const emit = defineEmits<{ close: [] }>()
type Field = typeof expenseFields[number]
const labels: Record<Field, string> = {
  permitYen: '釣券代', trainYen: '電車代', taxiYen: 'タクシー代', busYen: 'バス代',
  tollYen: '高速代', fuelYen: 'ガソリン代', lodgingYen: '宿泊費', foodYen: '食費',
}
const dialog = ref<HTMLDialogElement>()
const original = shallowRef<ExpenseSnapshot>()
const inputs = ref<Partial<Record<Field, string>>>({})
const transport = ref<TripExpense['transport'] | ''>('')
const confirmed = ref(false)
const loading = ref(true), saving = ref(false), error = ref(''), notice = ref('')
const visibleFields = computed<Field[]>(() => [
  'permitYen',
  ...(transport.value === 'public' || transport.value === 'mixed' ? (['trainYen', 'taxiYen', 'busYen'] as const) : []),
  ...(transport.value === 'motorcycle' || transport.value === 'mixed' ? (['tollYen', 'fuelYen'] as const) : []),
  'lodgingYen', 'foodYen',
])
// A prior draft may have transport amounts before its transport type is chosen.
const fields = computed(() => transport.value === '' ? expenseFields.filter(field =>
  visibleFields.value.includes(field) || inputs.value[field]?.trim()) : visibleFields.value)
function amounts() {
  const values: Partial<Record<Field, number>> = {}
  for (const field of fields.value) {
    const value = inputs.value[field]?.trim()
    if (value) values[field] = readWholeNumber(value, labels[field])
  }
  return values
}
const total = computed(() => {
  try { return tripExpenseTotal(amounts()).toLocaleString('ja-JP') + '円' }
  catch { return '金額を確認してください' }
})
const state = computed(() => original.value?.expense?.confirmedAt ? '確認済み' : original.value?.expense ? '入力途中' : '未登録')
const removed = computed(() => expenseFields.flatMap(field => {
  const input = inputs.value[field]?.trim()
  const previous = original.value?.expense?.[field]
  if (!fields.value.includes(field) && input) return [{ field, value: input }]
  return previous !== undefined && (!fields.value.includes(field) || !input) ? [{ field, value: String(previous) }] : []
}))
function apply(snapshot: ExpenseSnapshot) {
  original.value = snapshot
  inputs.value = Object.fromEntries(expenseFields.flatMap(field =>
    snapshot.expense?.[field] === undefined ? [] : [[field, String(snapshot.expense[field])]]))
  transport.value = snapshot.expense?.transport ?? ''
  confirmed.value = !!snapshot.expense?.confirmedAt
}
onMounted(async () => {
  dialog.value?.showModal()
  try { apply(await loadTripExpense(props.tripKey)) }
  catch (e) { error.value = (e as Error).message }
  finally { loading.value = false }
})
function changed() {
  confirmed.value = false
  notice.value = ''
}
async function save() {
  if (saving.value || !original.value) return
  error.value = ''; notice.value = ''
  try {
    const values = amounts()
    if (removed.value.length && !window.confirm(
      '次の費用項目を消去して保存しますか？\n' + removed.value.map(row => `${labels[row.field]}：${row.value}円`).join('\n')
    )) return
    const [kind, id] = original.value.key
    const parent = kind === 'detail' ? { tripKind: kind, tripId: id } : { tripKind: kind, tripId: id }
    const now = new Date(Math.max(Date.now(), Date.parse(original.value.expense?.updatedAt ?? '') + 1 || 0)).toISOString()
    const expense: TripExpense = { ...parent, ...values, updatedAt: now,
      ...(transport.value ? { transport: transport.value } : {}), ...(confirmed.value ? { confirmedAt: now } : {}) }
    saving.value = true
    apply(await saveTripExpense(original.value, expense, removed.value.length > 0))
    notice.value = '釣行費用を保存しました。'
  } catch (e) { error.value = (e as Error).message }
  finally { saving.value = false }
}
</script>

<template>
  <dialog ref="dialog" class="expense-dialog ledger-form-ui" aria-labelledby="expense-title" @cancel.prevent="!saving && emit('close')">
    <h2 id="expense-title">釣行費用</h2>
    <p v-if="loading" role="status">費用を読み込んでいます…</p>
    <form v-if="original" @submit.prevent="save">
      <p>{{ original.parent.fishingDate }} ・ {{ state }}</p>
      <fieldset :disabled="saving" class="form-card">
        <label>交通区分
          <select v-model="transport" @change="changed">
            <option value="">未選択</option>
            <option value="public">公共交通機関</option>
            <option value="motorcycle">バイク</option>
            <option value="mixed">公共交通機関とバイク</option>
            <option value="none">交通費なし（徒歩・自転車など）</option>
          </select>
        </label>
        <label v-for="field in fields" :key="field">{{ labels[field] }}
          <input v-model="inputs[field]" type="text" inputmode="numeric" @input="changed" />
        </label>
        <p class="expense-total">合計 <output>{{ total }}</output></p>
        <p v-if="removed.length" role="status">保存時に消去する項目
          <span v-for="row in removed" :key="row.field"> ・ {{ labels[row.field] }} {{ row.value }}円</span>
        </p>
        <label class="confirm-expense"><input v-model="confirmed" type="checkbox" />今回の費用をすべて入力しました（無料を含む）</label>
      </fieldset>
      <button class="primary-button" type="submit" :disabled="saving">費用を保存</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <button class="back-button" type="button" :disabled="saving" @click="emit('close')">閉じる</button>
  </dialog>
</template>

<style scoped>
.expense-dialog { width:min(520px,calc(100% - 24px)); max-height:90dvh; overflow:auto; padding:18px; border:1px solid #d9dee3; border-radius:16px; }
.expense-dialog::backdrop { background:#0007; }
.expense-dialog h2 { margin:0 0 8px; font-size:21px; }
.expense-dialog form { margin-top:8px; }
.form-card { display:grid; gap:10px; border:0; padding:0; margin:0 0 12px; min-width:0; }
.expense-total { display:flex; justify-content:space-between; gap:8px; padding:10px 0; border-top:1px solid var(--border); font-weight:700; }
.expense-total output { color:#13795b; }
.ledger-form-ui .confirm-expense { display:flex; gap:8px; align-items:center; min-height:44px; }
.confirm-expense input { width:auto; }
</style>
