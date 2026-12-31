<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue'
import { db, jstDay, tripExpenseTotal, type FishingStyle, type GearPurchaseEvent, type HistoricalTrip, type TripExpenseKey } from '../db/database'
import {
  deleteGearPurchase, deleteSummaryTrip, loadTripExpense, readWholeNumber, sameDayTrips,
  saveGearPurchase, saveSummaryTrip, validateActualDay, type ManualSummaryTrip,
} from '../utils/ledgerRecords'

const props = defineProps<{ mode: 'summary' | 'gear'; initialEntryId?: string }>()
const emit = defineEmits<{ back: []; expense: [key: TripExpenseKey]; detail: [] }>()
const styles = {
  AREA_TROUT: 'エリアトラウト', CHUBBING: 'チャビング', NATIVE_TROUT: 'ネイティブトラウト', BASS: 'バス', OTHER: 'その他',
}
const purchases = shallowRef<GearPurchaseEvent[]>([])
const trips = shallowRef<HistoricalTrip[]>([])
const facilities = shallowRef<{ id: string; name: string }[]>([])
const expectedPurchase = shallowRef<GearPurchaseEvent>()
const expectedTrip = shallowRef<ManualSummaryTrip>()
const entryId = ref('')
const date = ref('')
const quantity = ref(''), memo = ref(''), facilityName = ref(''), facilityId = ref('')
const style = ref<FishingStyle | ''>('')
const review = shallowRef<Awaited<ReturnType<typeof sameDayTrips>>>()
const busy = ref(false), error = ref(''), notice = ref('')
const savedKey = shallowRef<TripExpenseKey>()

async function refresh() {
  if (props.mode === 'gear') purchases.value = await db.gearPurchaseEvents.orderBy('purchaseDate').reverse().toArray()
  else {
    const [saved, rows] = await Promise.all([db.historicalTrips.orderBy('fishingDate').reverse().toArray(), db.facilities.toArray()])
    trips.value = saved
    facilities.value = rows.flatMap(row => typeof row.name === 'string' ? [{ id: row.id, name: row.name }] : [])
  }
}
onMounted(async () => {
  try {
    await refresh()
    if (!props.initialEntryId) return
    const row = props.mode === 'gear'
      ? purchases.value.find(purchase => purchase.id === props.initialEntryId)
      : trips.value.find((trip): trip is ManualSummaryTrip => trip.entryKind === 'manual' && trip.externalId === props.initialEntryId)
    if (row) openForm(row)
    else error.value = '編集する記録が見つかりません。'
  } catch (e) { error.value = (e as Error).message }
})

function openForm(row?: GearPurchaseEvent | ManualSummaryTrip) {
  error.value = ''; notice.value = ''; savedKey.value = undefined
  expectedPurchase.value = row && 'purchaseDate' in row ? row : undefined
  expectedTrip.value = row && 'entryKind' in row ? row : undefined
  entryId.value = expectedPurchase.value?.id ?? expectedTrip.value?.externalId ?? crypto.randomUUID()
  date.value = expectedPurchase.value?.purchaseDate ?? expectedTrip.value?.fishingDate ?? jstDay(new Date())
  quantity.value = String(expectedPurchase.value?.amountYen ?? expectedTrip.value?.catchCount ?? '')
  memo.value = expectedPurchase.value?.memo ?? ''
  facilityName.value = expectedTrip.value?.fishingAreaName ?? ''
  facilityId.value = expectedTrip.value?.facilityId ?? ''
  style.value = expectedTrip.value?.fishingStyle ?? ''
  review.value = undefined
}
async function saved(message: string) {
  entryId.value = ''
  notice.value = message
  try { await refresh() }
  catch { error.value = '保存は完了しました。一覧を更新できなかったため、画面を開き直してください。' }
}
async function submit(confirmed = false) {
  if (busy.value || !entryId.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    if (props.mode === 'gear') {
      const purchase = { id: entryId.value, purchaseDate: date.value, amountYen: readWholeNumber(quantity.value, '金額'),
        ...(memo.value.trim() ? { memo: memo.value.trim() } : {}) }
      await saveGearPurchase(purchase, expectedPurchase.value)
      await saved('釣具購入を保存しました。')
      return
    }
    const count = readWholeNumber(quantity.value, '総釣果数')
    const expected = expectedTrip.value
    if (!expected || expected.fishingDate !== date.value) validateActualDay(date.value)
    const candidates = !expected || date.value !== expected.fishingDate ? await sameDayTrips(date.value, entryId.value) : []
    if (candidates.length && (!confirmed || JSON.stringify(review.value) !== JSON.stringify(candidates))) {
      review.value = candidates
      return
    }
    const facilityLabel = facilityName.value.trim()
    const trip: ManualSummaryTrip = {
      externalId: entryId.value, entryKind: 'manual', source: expected?.source ?? 'manual',
      fishingDate: date.value, catchCount: count, recordGranularity: 'summary',
      ...(facilityId.value ? { facilityId: facilityId.value } : {}),
      ...(facilityLabel ? { fishingAreaName: facilityLabel } : {}),
      ...(style.value ? { fishingStyle: style.value } : {}),
    }
    await saveSummaryTrip(trip, expected, JSON.stringify(candidates))
    savedKey.value = ['summary', trip.externalId]
    await saved('集計釣行を保存しました。')
  } catch (e) { error.value = (e as Error).message }
  finally { busy.value = false }
}
async function remove(row: GearPurchaseEvent | ManualSummaryTrip) {
  if (busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    if ('purchaseDate' in row) {
      if (!window.confirm(`${row.purchaseDate} の釣具購入（${row.amountYen.toLocaleString('ja-JP')}円）を削除しますか？`)) return
      await deleteGearPurchase(row)
    } else {
      const snapshot = await loadTripExpense(['summary', row.externalId])
      if (JSON.stringify(snapshot.parent) !== JSON.stringify(row)) throw new Error('釣行が変更されました。画面を開き直してください。')
      const expense = snapshot.expense ? `\n関連する釣行費用 ${tripExpenseTotal(snapshot.expense).toLocaleString('ja-JP')}円も削除します。` : ''
      if (!window.confirm(`${row.fishingDate} の集計釣行を削除しますか？${expense}`)) return
      await deleteSummaryTrip(snapshot)
    }
    await saved('記録を削除しました。')
  } catch (e) { error.value = (e as Error).message }
  finally { busy.value = false }
}
</script>

<template>
  <div class="ledger-form-ui">
    <button type="button" class="back-button" :disabled="busy" @click="entryId ? entryId = '' : emit('back')">← 戻る</button>
    <h1>{{ mode === 'gear' ? '釣具購入' : '実施済みの釣行' }}</h1>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <button v-if="savedKey && !entryId" type="button" class="secondary-button" @click="emit('expense', savedKey)">保存した釣行の費用を入力</button>

    <form v-if="entryId" class="card" @submit.prevent="submit()">
      <fieldset :disabled="busy" class="form-card">
        <label>{{ mode === 'gear' ? '購入日' : '釣行日' }}
          <input v-model="date" type="date" required @input="review = undefined" />
        </label>
        <label>{{ mode === 'gear' ? '金額（税込・円）' : '総釣果数（匹）' }}
          <input v-model="quantity" type="text" inputmode="numeric" required />
        </label>
        <label v-if="mode === 'gear'">メモ（任意）<textarea v-model="memo" maxlength="20000" /></label>
        <template v-else>
          <label>既存の施設（任意）
            <select v-model="facilityId">
              <option value="">指定なし</option>
              <option v-for="facility in facilities" :key="facility.id" :value="facility.id">{{ facility.name }}</option>
            </select>
          </label>
          <label>釣り場名（任意）<input v-model="facilityName" maxlength="20000" /></label>
          <label>釣りスタイル（任意）
            <select v-model="style">
              <option value="">未設定</option>
              <option v-for="(label, value) in styles" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>
        </template>
      </fieldset>
      <section v-if="review?.length" aria-label="同日の釣行">
        <p>同日の記録があります。同じ釣行なら戻り、既存の記録を開いてください。</p>
        <ul><li v-for="row in review" :key="row.kind + row.id">{{ row.kind }} ・ {{ row.name ?? '施設未設定' }} ・ {{ styles[row.style as FishingStyle] ?? 'スタイル未設定' }}<span v-if="'count' in row"> ・ {{ row.count }}匹</span></li></ul>
        <button class="primary-button" type="button" :disabled="busy" @click="submit(true)">別の釣行として保存</button>
        <button type="button" class="back-button" :disabled="busy" @click="review = undefined; entryId = ''">入力を取り消す</button>
      </section>
      <button v-else class="primary-button" type="submit" :disabled="busy">保存する</button>
    </form>

    <template v-else>
      <button v-if="mode === 'gear'" type="button" class="primary-button" :disabled="busy" @click="openForm()">釣具購入を登録</button>
      <div v-else class="retrospective-options">
        <div>
          <button type="button" class="primary-button" :disabled="busy" aria-describedby="summary-format-note" @click="openForm()">集計形式で登録</button>
          <p id="summary-format-note">釣行日と総釣果数を記録します。時刻や個別釣果が不明でも登録できます。</p>
        </div>
        <div>
          <button type="button" class="secondary-button" :disabled="busy" aria-describedby="detail-format-note" @click="emit('detail')">詳細形式で登録</button>
          <p id="detail-format-note">実際の開始・終了日時や個別釣果を記録します。</p>
        </div>
      </div>
      <section v-if="mode === 'gear'" aria-label="購入履歴">
        <article v-for="row in purchases" :key="row.id" class="card ledger-row">
          <h2>{{ row.purchaseDate }} ・ {{ row.amountYen.toLocaleString('ja-JP') }}円</h2>
          <p v-if="row.memo">{{ row.memo }}</p>
          <button type="button" class="back-button" :disabled="busy" @click="openForm(row)">編集</button>
          <button type="button" class="back-button" :disabled="busy" @click="remove(row)">購入を削除</button>
        </article>
      </section>
      <section v-else aria-label="集計釣行">
        <article v-for="row in trips" :key="row.externalId" class="card ledger-row">
          <h2>{{ row.fishingDate }} ・ {{ row.catchCount }}匹</h2>
          <p>{{ facilities.find(f => f.id === row.facilityId)?.name ?? row.fishingAreaName ?? '施設未設定' }}</p>
          <button type="button" class="back-button" :disabled="busy" @click="emit('expense', ['summary', row.externalId])">釣行費用</button>
          <template v-if="row.entryKind === 'manual'">
            <button type="button" class="back-button" :disabled="busy" @click="openForm(row)">編集</button>
            <button type="button" class="back-button" :disabled="busy" @click="remove(row)">集計釣行を削除</button>
          </template>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
.form-card { border:0; padding:0; margin:0 0 12px; display:grid; gap:10px; min-width:0; }
.ledger-form-ui > h1 { margin:12px 0 18px; font-size:26px; }
.retrospective-options { display: grid; gap: 12px; }
.retrospective-options p { color: var(--text-muted); font-size: .875rem; }
.ledger-row { margin:12px 0; overflow-wrap:anywhere; }
.ledger-row h2 { margin:0; font-size:1rem; }
.ledger-row button { margin:8px 8px 0 0; }
</style>
