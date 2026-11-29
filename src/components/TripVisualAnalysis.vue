<script setup lang="ts">
import { computed, useId } from 'vue'
import AnalysisBand from './AnalysisBand.vue'
import AnalysisFish from './AnalysisFish.vue'
import { analysisFilters, successRateLabel, type AnalysisFilter, type TripVisualAnalysis } from '../utils/tripVisualAnalysis'
const props = withDefaults(defineProps<{ analysis: TripVisualAnalysis; filter: AnalysisFilter; exportMode?: boolean }>(), { exportMode: false })
defineEmits<{ 'update:filter': [value: AnalysisFilter] }>()
const groupName = useId()
const colors = ['#deeff5', '#a7d4e4', '#78b4cd', '#5087a8', '#325774']
const rate = computed(() => successRateLabel(props.analysis.successRate))
</script>
<template>
  <section class="visual-analysis" :class="{ 'export-mode': exportMode }" aria-label="釣果ビジュアル分析">
    <h3>釣果ビジュアル分析</h3>
    <div class="analysis-ratio" role="group" :aria-label="`キャッチ ${analysis.catchCount}匹、バラシ ${analysis.lostCount}件、キャッチ成功率 ${rate}`">
      <dl class="ratio-totals">
        <div><dt>キャッチ</dt><dd class="catch-total">{{ analysis.catchCount }}匹</dd></div>
        <div><dt>バラシ</dt><dd class="lost-total">{{ analysis.lostCount }}件</dd></div>
        <div><dt>成功率</dt><dd>{{ rate }}</dd></div>
      </dl>
      <div class="ratio-bar" aria-hidden="true">
        <div v-if="analysis.catchCount" class="ratio-catch" :style="{ width: `${analysis.successRate! * 100}%` }"></div>
        <div v-if="analysis.lostCount" class="ratio-lost" :style="{ width: `${(1 - analysis.successRate!) * 100}%` }"></div>
      </div>
      <p class="analysis-note">記録したキャッチとバラシの比率です。未記録のアタリは含みません。</p>
      <p v-if="!analysis.total" class="analysis-note">キャッチ・バラシの記録はありません。</p>
    </div>
    <div class="analysis-diagrams">
      <div class="range-distribution">
        <h4>ヒットレンジ分布</h4>
        <fieldset v-if="!exportMode" class="analysis-filters"><legend>レンジ表示</legend>
          <label v-for="(label, value) in analysisFilters" :key="value"><input type="radio" :name="groupName" :value="value" :checked="filter === value" @change="$emit('update:filter', value)" />{{ label }}</label>
        </fieldset>
        <p v-else class="filter-caption">レンジ表示：{{ analysisFilters[filter] }}</p>
        <div class="depth-bands" role="group" aria-label="水深帯別の釣果">
          <AnalysisBand v-for="(bucket, index) in analysis.ranges.slice(0, 5)" :key="bucket.key" :bucket="bucket" :filter="filter" :color="colors[index]" :deep="index >= 3" :style="index === 3 ? { color: '#071820' } : undefined" />
        </div>
        <div class="unassigned-bands" role="group" aria-label="水深帯に割り当てない記録">
          <AnalysisBand v-for="bucket in analysis.ranges.slice(5)" :key="bucket.key" :bucket="bucket" :filter="filter" />
        </div>
        <p class="analysis-note">水深帯はカテゴリの模式図です。実測水深や魚の位置を表しません。</p>
      </div>
      <div class="lost-distribution">
        <h4>バラシ発生位置</h4>
        <p class="analysis-note">上から見た水面（全バラシ）</p>
        <div class="distance-bands" role="group" aria-label="位置別のバラシ">
          <AnalysisBand v-for="(bucket, index) in analysis.distances.slice(0, 3)" :key="bucket.key" :bucket="bucket" filter="lost" distance :color="['#91bed0', '#c4e0eb', '#deeff5'][index]" />
          <div class="fishing-bank">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 64" width="60" height="54" aria-hidden="true"><g stroke="#404b54" stroke-width="5" stroke-linecap="round" fill="none"><circle cx="26" cy="23" r="7" fill="#404b54" /><path d="M26 33v24M12 44h30L60 4M26 56l-9 5m9-5 9 5" /></g></svg>
            <span>岸・釣り座</span>
          </div>
        </div>
        <div class="unassigned-bands" role="group" aria-label="位置に割り当てないバラシ"><AnalysisBand v-for="bucket in analysis.distances.slice(3)" :key="bucket.key" :bucket="bucket" filter="lost" distance /></div>
        <p class="analysis-note">位置はカテゴリの模式図です。距離を推定していません。</p>
      </div>
    </div>
    <div class="analysis-legend"><span><AnalysisFish />キャッチ</span><span><AnalysisFish lost />バラシ（×印）</span></div>
    <p class="analysis-note">魚1アイコン＝1記録。各区分・結果につき最大12個を表示し、残りは「ほか」の件数で示します。数値は全件です。</p>
  </section>
</template>
<style scoped>
.visual-analysis { --analysis-text:#203b47; --analysis-surface:#fff; margin:20px 0; padding:16px; border:1px solid #cad9dd; border-radius:14px; background:var(--analysis-surface); color:var(--analysis-text); min-width:0; overflow-wrap:anywhere; }
h3,h4 { color:inherit; margin:0 0 12px; } h3 { font-size:20px; } h4 { font-size:17px; margin-top:18px; }
.ratio-totals { display:flex; flex-wrap:wrap; gap:12px 20px; margin:0 0 12px; }
.ratio-totals > div { flex:1; min-width:65px; } dt { font-size:13px; } dd { margin:4px 0 0; font-size:24px; font-weight:800; line-height:1.4; }
.catch-total { color:#22785d; } .lost-total { color:#a85b22; }
.ratio-bar { display:flex; width:100%; height:24px; background:#e6ebee; border-radius:6px; overflow:hidden; }
.ratio-catch { background:#32976b; } .ratio-lost { background:#dc9650; }
.analysis-note { font-size:13px; line-height:1.6; margin:8px 0 0; }
.analysis-diagrams { min-width:0; } .range-distribution,.lost-distribution { min-width:0; }
.visual-analysis .analysis-filters { display:flex; flex-wrap:wrap; gap:4px 12px; min-width:0; margin:0 0 10px; padding:8px; border:1px solid #bacbd0; border-radius:8px; background:var(--analysis-surface); color:var(--analysis-text); }
legend { font-size:13px; padding:0 4px; } label { display:flex; align-items:center; gap:5px; min-height:44px; font-size:14px; cursor:pointer; }
input { margin:0; width:18px; height:18px; accent-color:#22785d; } input:focus-visible { outline:3px solid #13795b; outline-offset:3px; }
.depth-bands,.distance-bands,.unassigned-bands { display:grid; gap:4px; } .unassigned-bands { margin-top:8px; }
.fishing-bank { display:flex; align-items:center; justify-content:center; gap:12px; padding:4px 12px; background:#b4aa94; color:#203b47; border-radius:8px; font-size:14px; }
.analysis-legend { display:flex; flex-wrap:wrap; gap:8px 20px; margin-top:14px; font-size:14px; } .analysis-legend span { display:flex; align-items:center; gap:5px; }
.filter-caption { font-size:14px; margin:0 0 10px; }
.export-mode { margin:14px 0; padding:18px; } .export-mode h3 { font-size:24px; } .export-mode h4 { font-size:20px; }
.export-mode .analysis-diagrams { display:grid; grid-template-columns:1.3fr 1fr; gap:18px; } .export-mode .ratio-totals { margin-bottom:8px; }
@media (prefers-color-scheme: dark) {
  .visual-analysis:not(.export-mode) { --analysis-text:#e6f0f4; --analysis-surface:#192d38; border-color:#48616c; color-scheme:dark; }
  .visual-analysis:not(.export-mode) .catch-total { color:#a9efd1; }
  .visual-analysis:not(.export-mode) .lost-total { color:#ffcea5; }
}
</style>
