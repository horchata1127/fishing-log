<script setup lang="ts">
import type { ReviewJson } from '../db/database'
defineProps<{ value: ReviewJson }>()
const labels: Record<string,string> = { annual:'年別',year:'年',total:'捕獲合計',n:'件数',mean:'平均',median:'中央値',monthly:'月別',month:'月',season:'季節',sites:'釣り場',name:'名称',key:'区分',hour:'時間帯（JST）',exposure:'露出時間 h',catch:'捕獲',lost:'バラシ',reviewNotes:'振り返り・改善計画',topic:'項目',text:'内容',lures:'ルアー',ranges:'レンジ',actions:'アクション',speeds:'速度',limitations:'制約',sources:'出典',externalSources:'外部出典（原文）',recentReferenceOnly:'直近参考記録（集計には追加しません）',years:'年別順',seasons:'季節順',title:'タイトル',url:'出典URL（原文）',asOf:'分析日',periodStart:'開始日',periodEnd:'終了日',reviewId:'レビューID',status:'状態',ten:'10匹以上',low:'4匹以下',high:'20匹以上',zero:'0匹',max:'最大',sd:'標準偏差',definitions:'指標定義',dataScope:'データ範囲',findings:'発見',experiments:'改善実験',category:'比較区分',evidence:'根拠',sampleSize:'標本数',owner:'本人の評価',method:'集計方法' }
</script>

<template>
  <span v-if="value === null">不明</span>
  <span v-else-if="typeof value !== 'object'" class="value-text">{{ value }}</span>
  <ol v-else-if="Array.isArray(value)" class="value-list">
    <li v-for="(item,i) in value" :key="i"><ReviewValue :value="item" /></li>
  </ol>
  <dl v-else class="value-object">
    <template v-for="(item,key) in value" :key="key">
      <dt>{{ labels[String(key)] ?? key }}</dt><dd><ReviewValue :value="item" /></dd>
    </template>
  </dl>
</template>

<style scoped>
.value-text{white-space:pre-wrap;overflow-wrap:anywhere}.value-object{margin:.4rem 0;border-left:2px solid #d4e0e0;padding-left:.6rem}.value-object dt{font-weight:700;color:#345a60;margin-top:.5rem}.value-object dd{margin:.2rem 0 .6rem .4rem;overflow-wrap:anywhere}.value-list{padding-left:1.2rem}.value-list>li{margin:.6rem 0}
</style>
