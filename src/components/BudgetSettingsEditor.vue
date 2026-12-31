<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { type BudgetSettings } from '../db/database'
import { ensureBudgetSettings, saveBudgetSettings } from '../utils/ledgerBudget'
import { ledgerYen } from '../utils/ledgerActivity'
import { readWholeNumber } from '../utils/ledgerRecords'

const props = defineProps<{ year: number }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const settings = shallowRef<BudgetSettings>()
const amount = ref(''), goal = ref(''), reason = ref('')
const busy = ref(true), error = ref(''), notice = ref('')
const amountChanged = computed(() => !!settings.value && Number(amount.value) !== settings.value.annualBudgetYen)
const dateTime = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'short' })

function apply(value: BudgetSettings) {
  settings.value = value
  amount.value = String(value.annualBudgetYen)
  goal.value = String(value.annualTripGoal)
  reason.value = ''
}

onMounted(async () => {
  dialog.value?.showModal()
  try { apply(await ensureBudgetSettings(props.year)) }
  catch (e) { error.value = (e as Error).message }
  finally { busy.value = false }
})

async function save() {
  if (!settings.value || busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    apply(await saveBudgetSettings(settings.value,
      readWholeNumber(amount.value.trim(), '年間予算'),
      readWholeNumber(goal.value.trim(), '年間釣行目標'), reason.value))
    notice.value = '予算設定を保存しました。'
  } catch (e) { error.value = (e as Error).message }
  finally { busy.value = false }
}
</script>

<template>
  <dialog ref="dialog" class="budget-dialog ledger-form-ui" aria-labelledby="budget-settings-title"
    @cancel.prevent="!busy && emit('close')">
    <h2 id="budget-settings-title" tabindex="-1" autofocus>{{ year }}年度の予算設定</h2>
    <p v-if="busy && !settings" role="status">予算設定を読み込んでいます…</p>
    <form v-if="settings" @submit.prevent="save">
      <fieldset class="form-card" :disabled="busy">
        <label>年間予算（円）<input v-model="amount" type="text" inputmode="numeric" required @input="notice = ''" /></label>
        <label>年間釣行目標（回）<input v-model="goal" type="text" inputmode="numeric" required @input="notice = ''" /></label>
        <p class="note">釣行目標は参考値です。釣具購入は釣行費用と共通の予算で管理します。</p>
        <label v-if="amountChanged">予算の変更理由<textarea v-model="reason" rows="3" maxlength="20000" required /></label>
      </fieldset>
      <button class="primary-button" type="submit" :disabled="busy">予算設定を保存</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <section v-if="settings" aria-label="予算変更履歴">
      <h3>予算変更履歴</h3>
      <p v-if="!settings.changes.length">予算の増減履歴はありません。</p>
      <ol v-else>
        <li v-for="change in settings.changes.slice().reverse()" :key="change.changedAt">
          <time :datetime="change.changedAt">{{ dateTime.format(new Date(change.changedAt)) }}</time>
          <p><strong>{{ ledgerYen(change.beforeYen) }} → {{ ledgerYen(change.afterYen) }}</strong></p>
          <p>{{ change.reason }}</p>
        </li>
      </ol>
    </section>
    <button type="button" :disabled="busy" @click="emit('close')">閉じる</button>
  </dialog>
</template>

<style scoped>
.budget-dialog { width: min(520px, calc(100% - 24px)); max-height: 90dvh; padding: 16px; border: 1px solid var(--border); border-radius: 16px; overflow: auto; }
.budget-dialog::backdrop { background: #0007; }
h2 { margin: 0 0 8px; font-size: 1.125rem; }
.form-card { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; }
.note, time { color: var(--text-muted); font-size: .875rem; }
ol { padding-inline-start: 20px; overflow-wrap: anywhere; }
li { margin-bottom: 8px; }
</style>
