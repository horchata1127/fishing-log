<script setup lang="ts">
import { computed } from 'vue'
import AnalysisFish from './AnalysisFish.vue'
import { analysisFishIcons, visibleAnalysisCount, type AnalysisBucket, type AnalysisFilter } from '../utils/tripVisualAnalysis'
const props = withDefaults(defineProps<{ bucket: AnalysisBucket; filter?: AnalysisFilter; color?: string; deep?: boolean; distance?: boolean }>(), { filter: 'all', color: '#edf0f2' })
const counts = computed(() => visibleAnalysisCount(props.bucket, props.filter))
const icons = computed(() => analysisFishIcons(props.bucket, props.filter))
const description = computed(() => props.distance ? `${props.bucket.label}：バラシ ${counts.value.lost}件` : `${props.bucket.label}：キャッチ ${counts.value.catches}匹／バラシ ${counts.value.lost}件`)
</script>
<template>
  <div class="analysis-band" :class="{ deep }" role="group" :aria-label="description" :data-bucket="bucket.key">
    <svg class="band-background" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" aria-hidden="true"><rect width="100%" height="100%" rx="8" :fill="color" /></svg>
    <div class="band-content">
      <div class="band-heading"><strong>{{ bucket.label }}</strong><span v-if="distance">{{ counts.lost }}件</span><span v-else>{{ counts.catches }}匹 / {{ counts.lost }}件</span></div>
      <div v-if="icons.catches || icons.lost" class="fish-school" aria-hidden="true">
        <AnalysisFish v-for="n in icons.catches" :key="`catch-${n}`" :deep="deep" />
        <AnalysisFish v-for="n in icons.lost" :key="`lost-${n}`" lost :deep="deep" />
      </div>
      <p v-if="icons.extraCatches || icons.extraLost" class="extra-count">ほか<span v-if="icons.extraCatches">キャッチ {{ icons.extraCatches }}匹</span><span v-if="icons.extraLost"> バラシ {{ icons.extraLost }}件</span></p>
    </div>
  </div>
</template>
<style scoped>
.analysis-band { position:relative; min-width:0; color:#193e50; border-radius:8px; }
.band-background { position:absolute; inset:0; display:block; }
.band-content { position:relative; padding:10px 12px; min-height:55px; }
.band-heading { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:baseline; gap:4px 12px; font-size:14px; line-height:1.5; }
.band-heading strong { font-size:16px; }
.fish-school { display:flex; flex-wrap:wrap; gap:3px 5px; margin-top:6px; }
.deep { color:#fff; }
.extra-count { margin:4px 0 0; font-size:13px; line-height:1.5; }
</style>
