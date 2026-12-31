<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef } from 'vue'
import { liveQuery } from 'dexie'
import { db, type FishingTrip, type HistoricalTrip, type CatchRecord, type ArchivedReview, type HistoryImportBatch, type ReviewJson } from '../db/database'
import { analysisTrips, annualStats, groupAnalysis, tripSeason, detailedAnalysis, type AnalysisTrip } from '../utils/annualAnalysis'
import { validateHistoryPackage, previewHistory, applyHistory, previewHistoryBatchUndo, undoHistoryBatch, annotateReview, linkHistoryFacility, reviewHtml, downloadHistoryFile,
  type HistoryPackage, type HistoryPreview, type ImportDecisions } from '../utils/historyImport'
import ReviewValue from './ReviewValue.vue'

const props = defineProps<{ initialSummaryId?: string }>()
const emit = defineEmits<{ back: []; openTrip: [trip: FishingTrip]; expense: [externalId: string] }>()
const focusedSummary = ref(props.initialSummaryId)
const tab=ref<'analysis'|'trips'|'import'|'reviews'>(focusedSummary.value ? 'trips' : 'analysis'),busy=ref(false),error=ref(''),notice=ref('')
const trips=ref<FishingTrip[]>([]),old=ref<HistoricalTrip[]>([]),catches=ref<CatchRecord[]>([]),reviews=shallowRef<ArchivedReview[]>([]),batches=ref<HistoryImportBatch[]>([]),facilities=ref<{id:string;name:string}[]>([])
const subscription=liveQuery(async()=>db.transaction('r',[db.trips,db.historicalTrips,db.catches,db.archivedReviews,db.historyImportBatches,db.facilities],async()=>({
  trips:await db.trips.toArray(),old:await db.historicalTrips.toArray(),catches:await db.catches.toArray(),reviews:await db.archivedReviews.toArray(),batches:await db.historyImportBatches.toArray(),facilities:await db.facilities.toArray(),
}))).subscribe({next:data=>{trips.value=data.trips;old.value=data.old;catches.value=data.catches;reviews.value=data.reviews;batches.value=data.batches;facilities.value=data.facilities.filter(f=>typeof f.name==='string').map(f=>({id:f.id,name:f.name as string}))},error:e=>{error.value=String(e)}})
onUnmounted(()=>subscription.unsubscribe())
const all=computed(()=>analysisTrips(trips.value,old.value,catches.value,facilities.value))
const year=ref(''),facility=ref(''),season=ref(''),style=ref('AREA_TROUT')
const years=computed(()=>[...new Set(all.value.map(t=>t.date.slice(0,4)))].sort())
const places=computed(()=>[...new Map(all.value.map(t=>[t.facilityKey,t.facility])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'ja')))
const filtered=computed(()=>all.value.filter(t=>(!year.value||t.date.startsWith(year.value))&&(!facility.value||t.facilityKey===facility.value)&&(!season.value||tripSeason(t.date)===season.value)&&(!style.value||t.style===style.value)))
const listedTrips = computed(() => focusedSummary.value ? all.value.filter(row => row.externalId === focusedSummary.value) : filtered.value)
const stats=computed(()=>annualStats(filtered.value)),annual=computed(()=>groupAnalysis(filtered.value,t=>t.date.slice(0,4))),monthly=computed(()=>groupAnalysis(filtered.value,t=>t.date.slice(0,7)))
const detail=computed(()=>detailedAnalysis(trips.value,catches.value,filtered.value))
const facilityRows=computed(()=>[...new Map(filtered.value.map(t=>[t.facilityKey,t.facility])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'ja')))
const filteredYears=computed(()=>[...new Set(filtered.value.map(t=>t.date.slice(0,4)))].sort())
function cell(key:string,value:string,kind:'year'|'season') { const s=annualStats(filtered.value.filter(t=>t.facilityKey===key&&(kind==='year'?t.date.slice(0,4)===value:tripSeason(t.date)===value)));return s.n?`${num(s.mean)} / ${s.n}回`:'—' }
function num(n:number|null|undefined){return n==null?'—':Number(n.toFixed(2)).toLocaleString('ja-JP')}
function percent(n:number|null){return n===null?'—':`${num(n*100)}%`}
const styles=[['AREA_TROUT','エリアトラウト'],['CHUBBING','ハヤ釣り'],['NATIVE_TROUT','ネイティブトラウト'],['BASS','バス'],['OTHER','その他'],['UNKNOWN','未分類']]
const styleName=(key:string)=>key===''?'全釣り種（混合集計）':styles.find(s=>s[0]===key)?.[1]??'未分類'
const packageInput=shallowRef<HistoryPackage>(),preview=shallowRef<HistoryPreview>(),decisions=ref<ImportDecisions>({trips:{},reviews:{}})
const acknowledged=ref(false)
const pending=computed(()=>preview.value?.rows.filter(r=>r.status==='new'||r.status==='conflict'&&decisions.value.trips[r.trip.externalId]==='separate')??[])
const unresolvedDecisions=computed(()=>!!preview.value&&(preview.value.rows.some(r=>r.status==='conflict'&&!decisions.value.trips[r.trip.externalId])||preview.value.reviews.some(r=>r.status==='conflict'&&!decisions.value.reviews[r.review.reviewId])))
async function run(action:()=>Promise<void>){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await action()}catch(e){error.value=e instanceof Error?e.message:String(e)}finally{busy.value=false}}
async function selectFile(event:Event){const input=event.target as HTMLInputElement,file=input.files?.[0];input.value='';preview.value=undefined;packageInput.value=undefined;acknowledged.value=false;decisions.value={trips:{},reviews:{}};if(!file)return;await run(async()=>{
  if(file.size>20*1024*1024)throw new Error('20MB以下のファイルを選んでください。')
  packageInput.value=validateHistoryPackage(JSON.parse(await file.text()));preview.value=await previewHistory(packageInput.value)
})}
async function confirmImport(){await run(async()=>{if(!packageInput.value||!preview.value||!acknowledged.value||unresolvedDecisions.value)return;const result=await applyHistory(packageInput.value,preview.value,decisions.value);notice.value=`取り込み完了：旧釣行${result.externalIds.length}件・新規レビュー${result.reviewIds.length}件。既存の詳細記録は保持しました。`;preview.value=undefined;packageInput.value=undefined})}
async function undo(id: string) {
  await run(async () => {
    const { expenses, expenseSignature } = await previewHistoryBatchUndo(id)
    const expenseNotice = expenses.length ? '\n次の釣行費用も削除します。\n' +
      expenses.map(row => `${row.date} ${row.name ?? '施設未設定'} ${row.amountYen.toLocaleString('ja-JP')}円`).join('\n') : ''
    if (!confirm('この移行で追加した旧釣行とレビューを取り消しますか？ 先にバックアップを保存してください。' + expenseNotice)) return
    await undoHistoryBatch(id, expenseSignature)
    notice.value = '移行を取り消しました。'
  })
}
async function link(event:Event,id:string){const value=(event.target as HTMLSelectElement).value;await run(async()=>{await linkHistoryFacility(id,value||undefined);notice.value='元の施設名を保持して紐付けを更新しました。'})}
function open(t:AnalysisTrip){const trip=trips.value.find(v=>v.id===t.detailId);if(trip)emit('openTrip',trip)}
const selectedReviewId=ref(''),annotation=ref('')
const selectedReview=computed(()=>reviews.value.find(r=>r.reviewId===selectedReviewId.value)??reviews.value[0])
const kindName={original:'ようこちゃん',independent:'Codex独立分析',comparison:'比較・統合',owner:'本人の振り返り'}
const snapshotAnnual=computed(()=>{const s=selectedReview.value?.snapshot;if(!s||typeof s!=='object'||Array.isArray(s))return [];const a=s.annual;if(!Array.isArray(a))return [];return a.filter(r=>r&&typeof r==='object'&&!Array.isArray(r)).map(r=>{const v=r as Record<string,ReviewJson>;return {label:String(v.year??''),count:typeof v.total==='number'?v.total:typeof v.sum==='number'?v.sum:0}})})
async function saveAnnotation(){await run(async()=>{if(!selectedReview.value)return;await annotateReview(selectedReview.value.reviewId,annotation.value);annotation.value='';notice.value='追記を履歴に保存しました。固定スナップショットは保持しています。'})}
function exportReview(type:'json'|'html'){const r=selectedReview.value;if(!r)return;const filename=r.reviewId.replace(/[^\p{L}\p{N}_-]/gu,'_');downloadHistoryFile(`${filename}.${type}`,type==='json'?JSON.stringify({format:'fish-log-review-import',version:1,reviews:[{...r,importBatchId:undefined}]},null,2):reviewHtml(r),type==='json'?'application/json':'text/html')}
</script>

<template>
  <section class="history-screen">
    <button class="back-button" :disabled="busy" @click="emit('back')">← ホーム</button>
    <h1>釣行分析</h1>
    <nav class="tabs" aria-label="釣行分析メニュー"><button v-for="item in ([['analysis','年間分析'],['trips','釣行一覧'],['reviews','反省会'],['import','旧釣行・レビュー取込']] as const)" :key="item[0]" :aria-pressed="tab===item[0]" :disabled="busy" @click="tab=item[0]; focusedSummary=undefined">{{ item[1] }}</button></nav>
    <p v-if="error" role="alert">{{ error }}</p><p v-if="notice" role="status">{{ notice }}</p>
    <template v-if="tab==='analysis'||(tab==='trips' && !focusedSummary)">
      <div class="filters">
        <label>年度<select v-model="year"><option value="">全年度</option><option v-for="y in years" :key="y">{{ y }}</option></select></label>
        <label>釣り場<select v-model="facility"><option value="">全釣り場</option><option v-for="[key,name] in places" :key="key" :value="key">{{ name }}</option></select></label>
        <label>季節<select v-model="season"><option value="">全季節</option><option v-for="s in ['春','夏','秋','冬']" :key="s">{{ s }}</option></select></label>
        <label>釣り種<select v-model="style"><option value="">全釣り種（混合集計）</option><option v-for="[key,name] in styles" :key="key" :value="key">{{ name }}</option></select></label>
      </div>
      <p>対象：{{ styleName(style) }} / {{ filtered.at(-1)?.date ?? '—' }} ～ {{ filtered[0]?.date ?? '—' }}<br>集計記録 {{ filtered.filter(t=>t.granularity==='summary').length }}回・詳細記録 {{ filtered.filter(t=>t.granularity==='detail').length }}回。冬は12～2月、年は暦年です。</p>
    </template>
    <template v-if="tab==='analysis'">
      <div class="metrics" data-testid="annual-totals"><p><strong>{{ stats.n }}</strong>釣行</p><p><strong>{{ stats.total }}</strong>匹</p><p><strong>{{ num(stats.mean) }}</strong>平均</p><p><strong>{{ num(stats.median) }}</strong>中央値</p><p><strong>{{ num(stats.max) }}</strong>最大</p></div>
      <p>最小 {{ num(stats.min) }}匹 / Q1～Q3 {{ num(stats.q1) }}～{{ num(stats.q3) }}匹<br>つ抜け（10匹以上）{{ stats.ten }}回 / {{ percent(stats.tenRate) }}<br>低釣果（4匹以下）{{ stats.low }}回 / {{ percent(stats.lowRate) }}<br>20匹以上 {{ stats.twenty }}回 / 0匹 {{ stats.zero }}回</p>
      <p class="hint">平均の変化には釣り場・目的・季節の違いが含まれます。少数標本や釣果数だけで実力・満足度を判定しません。未訪問は「—」、0匹は有効な記録です。</p>
      <h2>年別・月別の捕獲数</h2>
      <div v-for="[label,rows] in [['年別',annual],['月別',monthly]] as const" :key="label" class="chart" :aria-label="label+'捕獲数グラフ'" role="img"><div v-for="r in rows" :key="r.label" class="bar-row"><span>{{ r.label }}</span><meter min="0" :max="Math.max(1,...rows.map(t=>t.total))" :value="r.total">{{ r.total }}</meter><span>{{ r.total }}匹 / {{ r.n }}回</span></div></div>
      <div class="table-scroll"><table><caption>年別成績</caption><thead><tr><th>年</th><th>回数</th><th>捕獲</th><th>平均</th><th>中央値</th><th>4匹以下</th></tr></thead><tbody><tr v-for="r in annual" :key="r.label"><th>{{ r.label }}</th><td>{{ r.n }}</td><td>{{ r.total }}</td><td>{{ num(r.mean) }}</td><td>{{ num(r.median) }}</td><td>{{ r.low }}</td></tr></tbody></table></div>
      <h2>釣り場 × 年・季節</h2><p>各セルは平均匹数 / 標本数です。</p>
      <div class="table-scroll"><table><caption>釣り場 × 年</caption><thead><tr><th>釣り場</th><th v-for="y in filteredYears" :key="y">{{ y }}</th></tr></thead><tbody><tr v-for="[key,name] in facilityRows" :key="key"><th>{{ name }}</th><td v-for="y in filteredYears" :key="y">{{ cell(key,y,'year') }}</td></tr></tbody></table></div>
      <div class="table-scroll"><table><caption>釣り場 × 季節</caption><thead><tr><th>釣り場</th><th v-for="s in ['春','夏','秋','冬']" :key="s">{{ s }}</th></tr></thead><tbody><tr v-for="[key,name] in facilityRows" :key="key"><th>{{ name }}</th><td v-for="s in ['春','夏','秋','冬']" :key="s">{{ cell(key,s,'season') }}</td></tr></tbody></table></div>
      <h2>詳細記録の分析</h2><p>{{ detail.n }}釣行・{{ detail.eventN }}イベント / 捕獲 {{ detail.caught }}匹・バラシ {{ detail.lost }}回 / イベント回収率 {{ percent(detail.recovery) }}</p>
      <p class="hint">回収率＝捕獲 / (捕獲＋バラシ)。未記録バイトは分母外。旧集計記録は時間・ルアー・バラシの分母に含めません。</p>
      <h3>時刻別捕獲/h（JST）</h3><p>開始・終了が分かる{{ detail.timedTrips }}釣行。休憩を含む経過時間。区間外・時刻不明のイベント{{ detail.excludedEvents }}件は時間帯の集計対象外です。</p>
      <div class="table-scroll"><table><thead><tr><th>時台</th><th>露出 h</th><th>釣行数</th><th>捕獲</th><th>バラシ</th><th>捕獲/h</th></tr></thead><tbody><tr v-for="h in detail.hourly" :key="h.hour"><th>{{ h.hour }}</th><td>{{ num(h.exposure) }}</td><td>{{ h.n }}</td><td>{{ h.caught }}</td><td>{{ h.lost }}</td><td>{{ num(h.rate) }}</td></tr></tbody></table></div>
      <p>サイズ既知 {{ detail.sizeKnown }}件 / サイズ不明 {{ detail.sizeMissing }}件（捕獲のみ）。大物のしきい値・過去の目的は推定しません。</p>
      <p class="hint">ルアー・レンジ・アクションは記録された件数です。投数・使用時間がないため、釣獲効率や因果関係を表しません。</p>
      <details v-for="[title,rows] in [['ルアー',detail.lures],['レンジ',detail.ranges],['アクション',detail.actions]] as const" :key="title"><summary>{{ title }}別</summary><div class="table-scroll"><table><thead><tr><th>区分</th><th>捕獲</th><th>バラシ</th><th>回収率</th></tr></thead><tbody><tr v-for="r in rows" :key="r.label"><th>{{ r.label }}</th><td>{{ r.caught }}</td><td>{{ r.lost }}</td><td>{{ percent(r.recovery) }}</td></tr></tbody></table></div></details>
    </template>
    <template v-else-if="tab==='trips'">
      <p v-if="!listedTrips.length">対象の釣行はありません。</p>
      <article v-for="t in listedTrips" :key="t.key" class="trip-card" :data-history-key="t.key"><strong>{{ t.date }} / {{ t.facility }}</strong><p>{{ styleName(t.style) }} / {{ t.count }}匹 / {{ t.granularity==='summary'?'集計記録：詳細不明':'詳細記録' }}</p>
        <button v-if="t.externalId" type="button" class="back-button" :disabled="busy" @click="emit('expense', t.externalId)">釣行費用</button>
        <template v-if="t.granularity==='summary'"><p class="hint">時刻・時間・バラシ・魚種・サイズ・ルアー・タックル・天候は不明です。元の施設名：{{ old.find(o=>o.externalId===t.externalId)?.fishingAreaName }}</p><label>施設を紐付け<select :value="old.find(o=>o.externalId===t.externalId)?.facilityId??''" :disabled="busy" @change="link($event,t.externalId!)"><option value="">未解決（元の名称を保持）</option><option v-for="f in facilities" :key="f.id" :value="f.id">{{ f.name }}</option></select></label></template>
        <button v-else @click="open(t)">釣行詳細を開く</button>
      </article>
    </template>
    <template v-else-if="tab==='import'">
      <h2>旧釣行・反省会の取り込み</h2><p>事前にホームからフルバックアップを保存してください。ファイル選択後にプレビューを確認します。直近参考記録は追加しません。</p>
      <label>専用JSONを選択<input data-testid="history-import" type="file" accept=".json,application/json" :disabled="busy" @change="selectFile"></label>
      <section v-if="preview" aria-label="取り込みプレビュー"><h3>取り込みプレビュー</h3><p>新規 {{ preview.rows.filter(r=>r.status==='new').length }}件 / 既存 {{ preview.rows.filter(r=>r.status==='existing').length }}件 / 競合 {{ preview.rows.filter(r=>r.status==='conflict').length }}件 / 施設未解決 {{ preview.rows.filter(r=>r.unresolved).length }}件 / エラー 0件</p><p>追加予定 {{ pending.length }}釣行・{{ pending.reduce((s,r)=>s+r.trip.catchCount,0) }}匹</p>
        <p>レビュー：新規 {{ preview.reviews.filter(r=>r.status==='new').length }}件・既存 {{ preview.reviews.filter(r=>r.status==='existing').length }}件・競合 {{ preview.reviews.filter(r=>r.status==='conflict').length }}件</p>
        <div v-for="row in preview.rows.filter(r=>r.status==='conflict')" :key="row.trip.externalId" class="trip-card"><p>{{ row.trip.fishingDate }} {{ row.trip.fishingAreaName }} {{ row.trip.catchCount }}匹</p><p>{{ row.reason }}</p><label>競合の扱い<select v-model="decisions.trips[row.trip.externalId]"><option :value="undefined">選択してください</option><option value="skip">追加しない</option><option value="separate">同じ日の別釣行として追加</option></select></label></div>
        <div v-for="row in preview.reviews.filter(r=>r.status==='conflict')" :key="row.review.reviewId"><p>{{ row.review.title }}：同じIDの内容が異なります。</p><label>レビューの扱い<select v-model="decisions.reviews[row.review.reviewId]"><option :value="undefined">選択してください</option><option value="skip">既存を保持し追加しない</option><option value="revision">原文を保持し改訂履歴に追加</option></select></label></div>
        <details><summary>全旧釣行を確認</summary><p v-for="r in preview.rows" :key="r.trip.externalId">{{ r.trip.fishingDate }} {{ r.trip.fishingAreaName }} {{ r.trip.catchCount }}匹 / {{ r.status }} {{ r.unresolved?'施設未解決':'' }}</p></details>
        <label class="check"><input v-model="acknowledged" type="checkbox">バックアップ・プレビュー・競合を確認しました</label><button class="primary-button" :disabled="busy||!acknowledged||unresolvedDecisions" @click="confirmImport">確認して取り込む</button>
      </section>
      <h3>移行履歴</h3><p v-if="!batches.length">まだ移行履歴はありません。</p><article v-for="b in batches" :key="b.id" class="trip-card"><p>{{ b.importedAt }} / {{ b.externalIds.length }}釣行・{{ b.reviewIds.length }}レビュー</p><button :disabled="busy" @click="undo(b.id)">この移行を取り消す</button></article>
    </template>
    <template v-else-if="tab==='reviews'">
      <h2>大反省会</h2><p>保存時点の固定スナップショットです。日常の年間分析とは独立しています。</p>
      <p v-if="!reviews.length">「旧釣行・レビュー取込」からレビューを取り込んでください。</p>
      <label v-else>レビューを選択<select v-model="selectedReviewId"><option v-for="r in reviews" :key="r.reviewId" :value="r.reviewId">{{ kindName[r.kind] }} / {{ r.title }}</option></select></label>
      <article v-if="selectedReview" data-testid="archived-review"><h3>{{ selectedReview.title }}</h3><p>{{ kindName[selectedReview.kind] }} / 分析者 {{ selectedReview.analyst }} / {{ selectedReview.asOf }}</p><p>{{ selectedReview.periodStart }} ～ {{ selectedReview.periodEnd }}<br>{{ selectedReview.dataScope }}</p>
        <h4>指標定義</h4><ul><li v-for="d in selectedReview.definitions" :key="d">{{ d }}</li></ul><h4>制約・出典</h4><ul><li v-for="d in [...selectedReview.limitations,...selectedReview.sources]" :key="d">{{ d }}</li></ul><p>関連レビュー：{{ selectedReview.relatedReviewIds.join('、') || 'なし' }}</p>
        <div v-if="snapshotAnnual.length" class="chart" role="img" aria-label="固定レビュー年別捕獲数"><div v-for="r in snapshotAnnual" :key="r.label" class="bar-row"><span>{{ r.label }}</span><meter min="0" :max="Math.max(1,...snapshotAnnual.map(t=>t.count))" :value="r.count">{{ r.count }}</meter><span>{{ r.count }}匹</span></div></div>
        <ReviewValue :value="selectedReview.snapshot" />
        <button @click="exportReview('json')">JSONで保存</button><button @click="exportReview('html')">HTMLで保存</button>
        <h4>追記・編集履歴</h4><p>原文を保持し、修正や本人の振り返りを追記できます。</p><label>レビューへの追記<textarea v-model="annotation" maxlength="20000" /></label><button :disabled="busy||!annotation.trim()" @click="saveAnnotation">追記を保存</button>
        <p v-for="(a,i) in selectedReview.annotations" :key="i">{{ a.at }}<br>{{ a.text }}</p>
        <details v-for="(revision,i) in selectedReview.revisions" :key="i"><summary>改訂 {{ i+1 }} / {{ revision.at }}</summary><ReviewValue :value="revision.snapshot" /></details>
      </article>
    </template>
  </section>
</template>

<style scoped>
.history-screen{min-width:0;max-width:100%;color:#203b42}.tabs{display:flex;flex-wrap:wrap;gap:.4rem;margin:1rem 0}.tabs button{flex:1 1 40%;padding:.7rem .35rem}.tabs [aria-pressed=true]{background:#235e63;color:white}.filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.8rem}label{display:block;font-weight:600;margin:.7rem 0}select,input[type=file],textarea{box-sizing:border-box;width:100%;max-width:100%;padding:.65rem;font:inherit;border:1px solid #94adaf;border-radius:.5rem;background:white;color:#203b42}textarea{min-height:7rem}.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.5rem}.metrics p{background:#e7f1f0;border-radius:.7rem;padding:.8rem;margin:0}.metrics strong{display:block;font-size:1.5rem}.table-scroll{max-width:100%;overflow-x:auto;margin:1rem 0}table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{border-bottom:1px solid #ccdada;text-align:left;padding:.6rem;white-space:nowrap}caption{text-align:left;font-weight:bold}.hint{font-size:.9rem;color:#53696d;line-height:1.6}.trip-card{padding:1rem;margin:1rem 0;border:1px solid #cadadb;border-radius:.75rem;overflow-wrap:anywhere}.chart{margin:1rem 0}.bar-row{display:grid;grid-template-columns:4rem minmax(20px,1fr) 7rem;align-items:center;gap:.4rem;margin:.5rem 0;font-size:.85rem}meter{width:100%;height:1.3rem;accent-color:#267775}.check{display:flex;gap:.5rem;align-items:flex-start}button{cursor:pointer;border:1px solid #9eb6b8;border-radius:.5rem;background:#f3f8f8;color:#24494e;padding:.6rem;margin:.2rem;max-width:100%}button:disabled{opacity:.5;cursor:default}h2{margin-top:1.8rem}details{margin:.8rem 0}summary{cursor:pointer;font-weight:600}[role=alert]{color:#a32525}p{line-height:1.65;overflow-wrap:anywhere}
</style>
