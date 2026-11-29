<script setup lang="ts">
defineProps<{ lost?: boolean; deep?: boolean }>()
</script>
<template>
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 20" width="28" height="20" aria-hidden="true" class="analysis-fish">
    <g :fill="lost ? (deep ? '#ffcea5' : '#a85b22') : (deep ? '#a9efd1' : '#22785d')" :stroke="deep ? '#193e50' : '#fff'" stroke-width="0.7">
      <path d="M12 10 2 3v14Z" />
      <ellipse cx="20" cy="10" rx="11" ry="7" />
    </g>
    <circle cx="26" cy="8" r="1.3" :fill="deep ? '#193e50' : '#fff'" />
    <path v-if="lost" d="m15 6 8 8m-8 0 8-8" :stroke="deep ? '#193e50' : '#fff'" stroke-width="2" stroke-linecap="round" />
  </svg>
</template>
<style scoped>
.analysis-fish { display:block; flex:0 0 28px; }
</style>
