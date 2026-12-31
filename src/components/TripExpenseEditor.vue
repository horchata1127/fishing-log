<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue'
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
const visualViewport = window.visualViewport
const viewport = ref({ height: window.innerHeight, top: 0, bottom: 0 })
const viewportStyle = computed(() => ({
  '--viewport-height': `${viewport.value.height}px`,
  '--viewport-top': `${viewport.value.top}px`,
  '--viewport-bottom': `${viewport.value.bottom}px`,
}))

function syncViewport() {
  const height = visualViewport?.height ?? window.innerHeight
  const top = visualViewport?.offsetTop ?? 0
  viewport.value = { height, top, bottom: Math.max(0, window.innerHeight - height - top) }
}

async function resizeViewport() {
  syncViewport()
  await nextTick()
  const focused = document.activeElement
  if (focused instanceof HTMLInputElement && dialog.value?.contains(focused)) {
    focused.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}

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
const savedState = computed(() => {
  const saved = original.value?.expense
  if (!saved) return '費用は未登録'
  return saved.confirmedAt ? '保存済み：確認済み' : '保存済み：入力途中'
})
const removed = computed(() => expenseFields.flatMap(field => {
  const input = inputs.value[field]?.trim()
  const previous = original.value?.expense?.[field]
  if (!fields.value.includes(field) && input) return [{ field, value: input }]
  return previous !== undefined && (!fields.value.includes(field) || !input) ? [{ field, value: String(previous) }] : []
}))
const hasUnsavedChanges = computed(() => {
  if (!original.value) return false
  const saved = original.value.expense
  if (transport.value !== (saved?.transport ?? '') || confirmed.value !== !!saved?.confirmedAt || removed.value.length) return true
  try {
    const values = amounts()
    return expenseFields.some(field => values[field] !== saved?.[field])
  } catch {
    return true
  }
})

function apply(snapshot: ExpenseSnapshot) {
  original.value = snapshot
  inputs.value = Object.fromEntries(expenseFields.flatMap(field =>
    snapshot.expense?.[field] === undefined ? [] : [[field, String(snapshot.expense[field])]]))
  transport.value = snapshot.expense?.transport ?? ''
  confirmed.value = !!snapshot.expense?.confirmedAt
}
onMounted(async () => {
  syncViewport()
  window.addEventListener('resize', resizeViewport)
  visualViewport?.addEventListener('resize', resizeViewport)
  visualViewport?.addEventListener('scroll', syncViewport)
  dialog.value?.showModal()
  try { apply(await loadTripExpense(props.tripKey)) }
  catch (e) { error.value = (e as Error).message }
  finally { loading.value = false }
})
onUnmounted(() => {
  window.removeEventListener('resize', resizeViewport)
  visualViewport?.removeEventListener('resize', resizeViewport)
  visualViewport?.removeEventListener('scroll', syncViewport)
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
  <dialog ref="dialog" class="expense-dialog ledger-form-ui" :class="{ compact: viewport.height < 460 }"
    :style="viewportStyle" aria-labelledby="expense-title" @cancel.prevent="!saving && emit('close')">
    <form @submit.prevent="save">
      <div class="expense-fields">
        <h2 id="expense-title" tabindex="-1" autofocus>釣行費用</h2>
        <p v-if="loading" role="status">費用を読み込んでいます…</p>
        <template v-if="original">
          <p class="expense-date">{{ original.parent.fishingDate }}</p>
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
            <p v-if="removed.length" role="status">保存時に消去する項目
              <span v-for="row in removed" :key="row.field"> ・ {{ labels[row.field] }} {{ row.value }}円</span>
            </p>
            <label class="confirm-expense"><input v-model="confirmed" type="checkbox" @change="notice = ''" />今回の費用をすべて入力しました（無料を含む）</label>
          </fieldset>
        </template>
      </div>
      <footer class="expense-footer">
        <div v-if="original" class="expense-state">
          <p>{{ savedState }}</p>
          <p class="unsaved-expense" role="status">{{ hasUnsavedChanges ? '未保存の変更があります' : '' }}</p>
        </div>
        <p v-if="original" class="expense-total">合計 <output>{{ total }}</output></p>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <div class="expense-actions">
          <button v-if="original" class="primary-button" type="submit" :disabled="saving">費用を保存</button>
          <button class="back-button" type="button" :disabled="saving" @click="emit('close')">閉じる</button>
        </div>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
.expense-dialog {
  --top-gap: max(12px, env(safe-area-inset-top));
  --bottom-gap: max(12px, env(safe-area-inset-bottom));
  --left-gap: max(12px, env(safe-area-inset-left));
  --right-gap: max(12px, env(safe-area-inset-right));
  --available-height: calc(var(--viewport-height) - var(--top-gap) - var(--bottom-gap));
  inset-block: calc(var(--viewport-top) + var(--top-gap)) calc(var(--viewport-bottom) + var(--bottom-gap));
  inset-inline: var(--left-gap) var(--right-gap);
  width: min(520px, calc(100% - var(--left-gap) - var(--right-gap)));
  max-height: var(--available-height);
  overflow: auto;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 16px;
}
.expense-dialog::backdrop { background:#0007; }
.expense-dialog h2 { margin:0 0 8px; font-size:21px; }
.expense-dialog form { display: flex; flex-direction: column; max-height: calc(var(--available-height) - 2px); }
.expense-fields { min-height: 8rem; overflow: auto; padding: 16px; scroll-padding-block: 8px; }
.expense-date { margin-bottom: 8px; color: var(--text-muted); }
.form-card { display:grid; gap:10px; border:0; padding:0; margin:0; min-width:0; overflow-wrap:anywhere; }
.expense-footer { display: grid; flex: none; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--border); }
.expense-state { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: .875rem; font-weight: 700; }
.unsaved-expense { color: #865716; }
.expense-total { display:flex; justify-content:space-between; gap:8px; font-weight:700; }
.expense-total output { color:#13795b; overflow-wrap:anywhere; text-align:right; }
.expense-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.expense-actions button { flex: 1 1 6rem; margin: 0; width: auto; }
.ledger-form-ui .confirm-expense { display:flex; gap:8px; align-items:center; min-height:44px; }
.confirm-expense input { width:auto; }
.compact form { max-height: none; }
.compact .expense-fields { overflow: visible; }
</style>
