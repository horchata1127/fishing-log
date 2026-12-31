import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test, after } from 'node:test'
import Dexie from 'dexie'
import { localTypeScript } from '../scripts/load-local-typescript.mjs'
const runtime=await localTypeScript()
const {db}=await runtime.load('src/db/database.ts')
const imp=await runtime.load('src/utils/historyImport.ts')
const analysis=await runtime.load('src/utils/annualAnalysis.ts')
const backup=await runtime.load('src/utils/backup.ts')
const fixture=await runtime.load('tests/historyFixture.ts')
after(async()=>{db.close();await runtime.close()})
const file=data=>new File([JSON.stringify(data)],'synthetic.json',{type:'application/json'})
const reset=()=>backup.importBackup(file(fixture.historyBackupScenario()))
const tables=async()=>JSON.stringify(await Promise.all(db.tables.map(t=>t.toArray())))
const importAll=async(data=fixture.historyScenario(),decisions={trips:{},reviews:{}})=>{
  const input=imp.validateHistoryPackage(data),preview=await imp.previewHistory(input)
  return imp.applyHistory(input,preview,decisions)
}

test('summary import is atomic, idempotent, preserves zero/null, references are never cloned, and original events remain byte-identical',async()=>{
  await reset();const before=JSON.stringify(await db.catches.toArray()),trips=JSON.stringify(await db.trips.toArray())
  const input=imp.validateHistoryPackage(fixture.historyScenario()),preview=await imp.previewHistory(input)
  assert.deepEqual(preview.rows.map(r=>r.status),['new','new']);assert.equal(preview.rows.filter(r=>r.unresolved).length,2)
  await imp.applyHistory(input,preview,{trips:{},reviews:{}})
  assert.equal(await db.historicalTrips.count(),2);assert.equal(await db.archivedReviews.count(),1)
  const zero=await db.historicalTrips.get('synthetic:zero');assert.equal(zero.catchCount,0);assert.equal(zero.startedAt,null);assert.equal(zero.facilityId,undefined)
  const again=await importAll();assert.equal(again.externalIds.length,0);assert.equal(await db.historyImportBatches.count(),1)
  assert.equal(JSON.stringify(await db.catches.toArray()),before);assert.equal(JSON.stringify(await db.trips.toArray()),trips)
})
test('malformed files, totals, duplicate IDs, dates, counts and unknown fields reject before writing',async()=>{
  await reset();const before=await tables()
  const mutations=[p=>p.version=2,p=>p.format='fishing-log-backup',p=>p.historicalTrips=null,p=>p.validation.historicalCatchTotal=1,
    p=>p.historicalTrips.push(p.historicalTrips[0]),p=>p.historicalTrips[0].fishingDate='2026-02-30',p=>p.historicalTrips[0].catchCount=-1,
    p=>p.historicalTrips[0].catchCount=1.5,p=>p.historicalTrips[0].catchCount=null,p=>p.historicalTrips[0].startedAt='2026-01-01T00:00:00Z',
    p=>p.historicalTrips[0].fishSizeCm=0,p=>p.historicalTrips[0].importBatchId='untrusted',p=>p.review.reviewNotes=[{text:3}],p=>p.review.limitations=[null]]
  for(const mutate of mutations){const p=fixture.historyScenario();mutate(p);assert.throws(()=>imp.validateHistoryPackage(p));assert.equal(await tables(),before)}
})
test('same-day collisions require explicit choices; separate visits are allowed; same external ID never overwrites',async()=>{
  await reset();const p=fixture.historyScenario();p.historicalTrips[0].fishingDate='2026-10-10'
  const input=imp.validateHistoryPackage(p),preview=await imp.previewHistory(input)
  assert.equal(preview.rows[0].status,'conflict');const before=await tables()
  await assert.rejects(()=>imp.applyHistory(input,preview,{trips:{},reviews:{}}),/競合/);assert.equal(await tables(),before)
  await imp.applyHistory(input,preview,{trips:{'synthetic:zero':'separate'},reviews:{}})
  assert.equal(await db.historicalTrips.count(),2)
  const changed=fixture.historyScenario();changed.historicalTrips[0].catchCount=4;changed.validation.historicalCatchTotal=24
  const next=imp.validateHistoryPackage(changed),view=await imp.previewHistory(next)
  await assert.rejects(()=>imp.applyHistory(next,view,{trips:{'synthetic:zero':'separate'},reviews:{}}),/上書き/)
  assert.equal((await db.historicalTrips.get('synthetic:zero')).catchCount,0)
})
test('facility candidates require an existing ID; unique aliases resolve and ambiguous names remain unresolved',()=>{
  const facilities=[{id:'a',name:'Pond A',aliases:['Ａ　Ｐｏｎｄ']},{id:'b',name:'Pond B'}]
  assert.equal(imp.resolveHistoryFacility({facilityIdCandidate:'a',fishingAreaName:'Other'},facilities),'a')
  assert.equal(imp.resolveHistoryFacility({facilityIdCandidate:'missing',fishingAreaName:'A Pond'},facilities),'a')
  assert.equal(imp.resolveHistoryFacility({fishingAreaName:'Pond C'},facilities),undefined)
  assert.equal(imp.resolveHistoryFacility({fishingAreaName:'Pond A'},[...facilities,{id:'c',name:'Pond A'}]),undefined)
})
test('stale previews and late database failures roll back all summary/review/batch writes',async()=>{
  await reset();const input=imp.validateHistoryPackage(fixture.historyScenario()),preview=await imp.previewHistory(input)
  await db.trips.update(1,{memo:'changed after preview'});const changed=await tables()
  await assert.rejects(()=>imp.applyHistory(input,preview,{trips:{},reviews:{}}),/プレビュー/);assert.equal(await tables(),changed)
  const fresh=await imp.previewHistory(input)
  const fail=()=>{throw Error('injected review write failure')};db.archivedReviews.hook('creating',fail)
  try{await assert.rejects(()=>imp.applyHistory(input,fresh,{trips:{},reviews:{}}),/injected/)}finally{db.archivedReviews.hook('creating').unsubscribe(fail)}
  assert.equal(await tables(),changed)
})
test('annual counts separate styles, unknowns and summary data; JST exposure excludes early departure and missing timestamps',()=>{
  const b=fixture.historyBackupScenario().data,rows=analysis.analysisTrips(b.trips,fixture.historyScenario().historicalTrips,b.catches),area=rows.filter(t=>t.style==='AREA_TROUT')
  assert.deepEqual(analysis.annualStats(area),{n:3,total:21,mean:7,median:1,q1:.5,q3:10.5,min:0,max:20,ten:1,low:2,twenty:1,zero:1,tenRate:1/3,lowRate:2/3})
  const d=analysis.detailedAnalysis(b.trips,b.catches,area)
  assert.equal(d.caught,1);assert.equal(d.lost,1);assert.equal(d.recovery,.5);assert.deepEqual(d.hourly.map(h=>[h.hour,h.exposure,h.n,h.caught,h.lost]),[[8,.5,1,0,0],[9,1,1,1,1]])
  assert.equal(d.hourly.find(h=>h.hour===10),undefined)
  const open=analysis.detailedAnalysis([{...b.trips[0],endedAt:undefined}],b.catches,area);assert.equal(open.hourly.length,0);assert.equal(open.excludedEvents,2)
  const unknown=analysis.analysisTrips([{...b.trips[0],fishingStyle:undefined}],[],[]);assert.equal(unknown[0].style,'UNKNOWN')
  assert.equal(analysis.annualStats([]).mean,null);assert.equal(analysis.tripSeason('2026-12-01'),'冬')
})
test('three viewpoints coexist, annotations preserve frozen values, exports are escaped and revisions do not duplicate',async()=>{
  await reset();await importAll();await importAll(fixture.independentReviewScenario());assert.equal(await db.archivedReviews.count(),3)
  const original=await db.archivedReviews.get('synthetic-original'),frozen=JSON.stringify(original.snapshot)
  await imp.annotateReview(original.reviewId,'Correction, original retained')
  await db.catches.add({tripId:1,caughtAt:new Date(),lureName:'New record'})
  assert.equal(JSON.stringify((await db.archivedReviews.get(original.reviewId)).snapshot),frozen)
  const html=imp.reviewHtml(original);assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'))
  const exportPkg={format:'fish-log-review-import',version:1,reviews:[{...original,importBatchId:undefined}]}
  assert.equal(imp.validateHistoryPackage(exportPkg).reviews[0].reviewId,original.reviewId)
  const changed=fixture.independentReviewScenario();changed.reviews[0].snapshot={total:22}
  await importAll(changed,{trips:{},reviews:{'synthetic-independent':'revision'}})
  await importAll(changed,{trips:{},reviews:{'synthetic-independent':'revision'}})
  const revised=await db.archivedReviews.get('synthetic-independent');assert.equal(revised.revisions.length,1);assert.equal(revised.snapshot.total,21)
  const inbound={...await db.archivedReviews.get(original.reviewId),importBatchId:undefined}
  inbound.annotations.push({at:'2026-12-20T04:00:00.000Z',text:'Imported annotation from another device'})
  const pkg={format:'fish-log-review-import',version:1,reviews:[inbound]},input=imp.validateHistoryPackage(pkg)
  assert.equal((await imp.previewHistory(input)).reviews[0].status,'conflict')
  await importAll(pkg,{trips:{},reviews:{[original.reviewId]:'revision'}})
  await importAll(pkg,{trips:{},reviews:{[original.reviewId]:'revision'}})
  const updated=await db.archivedReviews.get(original.reviewId)
  assert.equal(updated.revisions.length,1);assert.equal(updated.revisions[0].snapshot.annotations.at(-1).text,'Imported annotation from another device')
  assert.equal(updated.annotations.length,1)
  assert.equal((await imp.previewHistory(imp.validateHistoryPackage(fixture.historyScenario()))).reviews[0].status,'existing')
  const reordered=structuredClone(fixture.independentReviewScenario());reordered.reviews[0].snapshot={findings:'Frozen value',total:21}
  assert.equal((await imp.previewHistory(imp.validateHistoryPackage(reordered))).reviews[0].status,'existing')
})
test('v13 backup round trip, validation, transaction rollback, legacy restore and batch undo preserve compatibility',async()=>{
  await reset();const batch=await importAll();await importAll(fixture.independentReviewScenario())
  const b=await backup.createBackup();assert.equal(b.version,13)
  const json=JSON.parse(JSON.stringify(b));backup.validateBackup(json)
  await backup.importBackup(file(json));assert.deepEqual(await db.historicalTrips.toArray(),b.data.historicalTrips);assert.deepEqual(await db.archivedReviews.toArray(),b.data.archivedReviews)
  const broken=structuredClone(json);broken.data.historicalTrips[0].facilityId='missing'
  assert.throws(()=>backup.validateBackup(broken),/施設参照/)
  const before=await tables(),fail=()=>{throw Error('restore injected failure')};db.archivedReviews.hook('creating',fail)
  try{await assert.rejects(()=>backup.importBackup(file(json)),/injected/)}finally{db.archivedReviews.hook('creating').unsubscribe(fail)}
  assert.equal(await tables(),before)
  await imp.undoHistoryBatch(batch.id);assert.equal(await db.historicalTrips.count(),0);assert.equal(await db.catches.count(),3)
  await importAll();await backup.importBackup(file(fixture.historyBackupScenario()));assert.equal(await db.historicalTrips.count(),0);assert.equal(await db.archivedReviews.count(),0)
  // Existing lure-master restore history still selects v9 after a v13 restore.
  const legacyExport=await backup.createBackup();assert.equal(legacyExport.data.historicalTrips,undefined);assert.equal(legacyExport.version,9)
})
test('additive v12 to v14 upgrade retains every old row and introduces empty history stores',async()=>{
  await reset();const stores=Object.fromEntries(db.tables.filter(t=>!['historicalTrips','archivedReviews','historyImportBatches','tripExpenses','gearPurchaseEvents','budgetSettings'].includes(t.name)).map(t=>[t.name,[t.schema.primKey.src,...t.schema.indexes.map(i=>i.src)].join(',')]))
  const data=await db.trips.toArray();await db.delete()
  const legacy=new Dexie('FishingLogDatabase');legacy.version(12).stores(stores);await legacy.open();await legacy.table('trips').bulkAdd(data);legacy.close()
  await db.open();assert.equal(db.verno,14);assert.deepEqual(await db.trips.toArray(),data);assert.equal(await db.historicalTrips.count(),0);assert.equal(await db.archivedReviews.count(),0)
})
