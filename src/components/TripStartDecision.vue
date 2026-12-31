<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { FishingTrip, TripExpenseKey } from '../db/database'
import type { StartDecision } from '../utils/ledgerBudget'
import { ledgerYen } from '../utils/ledgerActivity'

defineProps<{ decision: StartDecision }>()
const emit = defineEmits<{
  expense: [key: TripExpenseKey]
  budget: [year: number]
  resume: [trip: FishingTrip]
  approve: [approval: string]
  cancel: []
}>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog v-if="decision.kind === 'borrow'" ref="dialog" class="start-dialog ledger-form-ui" aria-labelledby="borrow-title"
    @cancel.prevent="emit('cancel')">
    <h2 id="borrow-title">前借りして釣行を開始しますか？</h2>
    <p>月間残高 <strong>{{ ledgerYen(decision.monthlyRemaining) }}</strong></p>
    <p>年間残高 <strong>{{ ledgerYen(decision.annualRemaining) }}</strong></p>
    <p>当月の配分を使い切っています。今回の支出で月間残高がマイナスになると、翌月以降の利用可能額が減ります。</p>
    <div class="start-actions">
      <button type="button" autofocus @click="emit('cancel')">キャンセル</button>
      <button type="button" class="approve" @click="emit('approve', decision.approval)">前借りして開始</button>
    </div>
  </dialog>

  <section v-else class="card ledger-form-ui start-block" aria-labelledby="start-block-title">
    <h2 id="start-block-title">新しい釣行を開始できません</h2>
    <template v-if="decision.kind === 'unconfirmed'">
      <p role="alert">費用未確認の釣行が {{ decision.due.length }}件あります。費用を入力・確認して保存し、もう一度開始してください。</p>
      <ul>
        <li v-for="row in decision.due" :key="row.key.join(':')">
          <span>{{ row.date }} {{ row.name }}（{{ row.state }}）</span>
          <button type="button" :aria-label="`${row.name}の釣行費用`" @click="emit('expense', row.key)">釣行費用</button>
        </li>
      </ul>
    </template>
    <template v-else-if="decision.kind === 'annual'">
      <p role="alert">{{ decision.year }}年度の年間残高は {{ ledgerYen(decision.annualRemaining) }}です。登録済み支出や年度予算を確認してください。</p>
      <button type="button" @click="emit('budget', decision.year)">予算設定・変更履歴</button>
    </template>
    <template v-else>
      <p role="alert">進行中の釣行があります。新しい釣行を始めるには、進行中の釣行を終了してください。</p>
      <button type="button" @click="emit('resume', decision.trip)">{{ decision.trip.fishingAreaName }}を再開</button>
    </template>
  </section>
</template>

<style scoped>
.start-block { margin-top: 12px; overflow-wrap: anywhere; }
h2 { margin: 0 0 8px; font-size: 1.125rem; }
.start-block ul { list-style: none; margin: 8px 0 0; padding: 0; }
.start-block li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 0; border-top: 1px solid var(--border); }
.start-block > button { margin-top: 8px; }
.start-dialog { width: min(440px, calc(100% - 24px)); max-height: 90dvh; padding: 16px; border: 1px solid var(--border); border-radius: 16px; }
.start-dialog::backdrop { background: #0007; }
.start-dialog p + p { margin-top: 6px; }
.start-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; margin-top: 12px; }
.start-actions .approve { color: #fff; background: #13795b; border-color: #13795b; }
</style>
