// Read-only analysis. Deliberately never access review/validation or secondary reports.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'

export function stats(values) {
  const a = [...values].sort((x,y)=>x-y), n=a.length
  const q = p => { if (!n) return null; const i=(n-1)*p, j=Math.floor(i); return a[j]+(a[Math.ceil(i)]-a[j])*(i-j) }
  const sum=a.reduce((s,v)=>s+v,0), mean=n?sum/n:null
  return { n, sum, mean, median:q(.5), q1:q(.25), q3:q(.75), iqr:n?q(.75)-q(.25):null,
    min:n?a[0]:null,max:n?a[n-1]:null,sd:n>1?Math.sqrt(a.reduce((s,v)=>s+(v-mean)**2,0)/(n-1)):null,
    ten:a.filter(v=>v>=10).length,low:a.filter(v=>v<=4).length,twenty:a.filter(v=>v>=20).length,zero:a.filter(v=>v===0).length }
}
const group=(rows,key)=>Object.fromEntries([...new Set(rows.map(key))].sort().map(k=>[k,stats(rows.filter(r=>key(r)===k).map(r=>r.count))]))
const season=d=>['冬','冬','春','春','春','夏','夏','夏','秋','秋','秋','冬'][Number(d.slice(5,7))-1]
const name=s=>s.normalize('NFKC').replace(/[\s・･]/g,'').toLocaleLowerCase('ja-JP')
const hash=s=>createHash('sha256').update(s).digest('hex')

export async function analyze(historyPath, backupPath, outPath, cutoff='2026-12-19') {
  const [hs,bs]=await Promise.all([readFile(historyPath,'utf8'),readFile(backupPath,'utf8')])
  const historicalTrips=JSON.parse(hs).historicalTrips, backup=JSON.parse(bs)
  if (!Array.isArray(historicalTrips)||backup.format!=='fishing-log-backup') throw Error('Invalid input')
  const b=backup.data, facilityById=new Map(b.facilities.map(f=>[f.id,f]))
  const facility=n=>b.facilities.filter(f=>[f.name,...(f.aliases??[])].some(a=>name(a)===name(n)))
  const resolveFacility=t=>{
    const candidate=facilityById.get(t.facilityId??t.facilityIdCandidate)
    if(candidate) return {key:candidate.id,label:candidate.name}
    const found=facility(t.fishingAreaName)
    return found.length===1?{key:found[0].id,label:found[0].name}:{key:'name:'+name(t.fishingAreaName),label:t.fishingAreaName}
  }
  const ids=new Set()
  for(const t of historicalTrips){
    if(!t.externalId||ids.has(t.externalId)||!/^\d{4}-\d{2}-\d{2}$/.test(t.fishingDate)||new Date(t.fishingDate).toISOString().slice(0,10)!==t.fishingDate||!Number.isSafeInteger(t.catchCount)||t.catchCount<0||t.recordGranularity!=='summary')throw Error('Invalid historical trip')
    ids.add(t.externalId)
  }
  const tripIds=new Set(b.trips.map(t=>t.id));if(tripIds.size!==b.trips.length||b.catches.some(c=>!tripIds.has(c.tripId)))throw Error('Invalid detail references')
  const old=historicalTrips.map(t=>({...t,...resolveFacility(t),kind:'summary',count:t.catchCount}))
  const detail=b.trips.map(t=>({...t,...resolveFacility(t),kind:'detail',count:b.catches.filter(c=>c.tripId===t.id&&c.resultType!=='lost').length}))
  const collisions=[]
  const all=[...old,...detail]
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)if(all[i].fishingDate===all[j].fishingDate&&all[i].key===all[j].key&&all[i].fishingStyle===all[j].fishingStyle)collisions.push([all[i].externalId??all[i].id,all[j].externalId??all[j].id])
  const rows=all.filter(t=>t.fishingStyle==='AREA_TROUT'&&t.fishingDate<=cutoff).sort((a,b)=>a.fishingDate.localeCompare(b.fishingDate))
  const selected=detail.filter(t=>t.fishingStyle==='AREA_TROUT'&&t.fishingDate<=cutoff), selectedIds=new Set(selected.map(t=>t.id))
  const events=b.catches.filter(c=>selectedIds.has(c.tripId)), caught=events.filter(c=>c.resultType!=='lost'), lost=events.filter(c=>c.resultType==='lost')
  const hourly=Array.from({length:24},(_,hour)=>({hour,exposureHours:0,catch:0,lost:0,n:0}))
  const elapsed=[], invalidTimes=[], stocking=[]
  for(const t of selected){
    const start=Date.parse(t.startedAt),end=Date.parse(t.endedAt)
    const ev=events.filter(c=>c.tripId===t.id)
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start){invalidTimes.push(t.id);continue}
    const valid=ev.filter(c=>Date.parse(c.caughtAt)>=start&&Date.parse(c.caughtAt)<=end)
    invalidTimes.push(...ev.filter(c=>!valid.includes(c)).map(c=>`catch:${c.id}`))
    const hours=(end-start)/3600000
    elapsed.push({id:t.id,date:t.fishingDate,facility:t.label,hours,catch:valid.filter(c=>c.resultType!=='lost').length,lost:valid.filter(c=>c.resultType==='lost').length,sizeMissing:ev.filter(c=>c.fishSizeCm==null).length,eventN:ev.length})
    const seen=new Set()
    for(let a=start;a<end;){
      const next=Math.min(end,(Math.floor(a/3600000)+1)*3600000),hour=new Date(a+9*3600000).getUTCHours()
      hourly[hour].exposureHours+=(next-a)/3600000;seen.add(hour);a=next
    }
    for(const hour of seen)hourly[hour].n++
    for(const c of valid){const hour=new Date(Date.parse(c.caughtAt)+9*3600000).getUTCHours();hourly[hour][c.resultType==='lost'?'lost':'catch']++}
    const releases=b.tripEvents.filter(e=>e.tripId===t.id&&e.type==='stocking')
    for(const e of releases){
      const at=Date.parse(e.occurredAt),window=30*60000
      const complete=at-window>=start&&at+window<=end,overlap=releases.some(o=>o.id!==e.id&&Math.abs(Date.parse(o.occurredAt)-at)<2*window)
      const exact=e.timePrecision!=='unknown'&&e.timePrecision!=='approximate'
      const located=!!e.zoneId
      const matching=c=>!!e.zoneId&&c.zoneId===e.zoneId
      stocking.push({tripId:t.id,id:e.id,complete,overlap,exact,located,eligible:complete&&!overlap&&exact&&located,
        before:valid.filter(c=>c.resultType!=='lost'&&matching(c)&&Date.parse(c.caughtAt)>=at-window&&Date.parse(c.caughtAt)<at).length,
        after:valid.filter(c=>c.resultType!=='lost'&&matching(c)&&Date.parse(c.caughtAt)>=at&&Date.parse(c.caughtAt)<at+window).length})
    }
  }
  const byFacilityYear=group(rows,r=>`${r.key}|${r.fishingDate.slice(0,4)}`)
  const years=[...new Set(rows.map(r=>r.fishingDate.slice(0,4)))].sort()
  const common=[...new Set(rows.map(r=>r.key))].filter(k=>years.every(y=>byFacilityYear[k+'|'+y]))
  const adjusted=Object.fromEntries(years.map(y=>[y,{commonFacilities:common.length,equalWeightedMean:common.length?common.reduce((s,k)=>s+byFacilityYear[k+'|'+y].mean,0)/common.length:null,n:rows.filter(r=>common.includes(r.key)&&r.fishingDate.startsWith(y)).length}]))
  let run=0,maxRun=0;for(const r of rows){run=r.count<=4?run+1:0;maxRun=Math.max(maxRun,run)}
  const result={frozenAt:new Date().toISOString(),cutoff,method:'独立再集計。指示書の参考値は既読。review/validation/Excel/HTMLは一次入力に不使用。',
    inputHashes:{historicalFile:hash(hs),historicalTrips:hash(JSON.stringify(historicalTrips)),backupFile:hash(bs),code:hash(await readFile(new URL(import.meta.url),'utf8'))},
    definitions:{missing:'null/undefinedは不明。0匹は有効。旧記録は時間・サイズ・ルアー・バラシ不明。',quartiles:'線形補間 (n−1)p',low:'<=4',ten:'>=10',twenty:'>=20',hourly:'JST、休憩含む開始〜終了の経過時間。捕獲は区間内のみ。',style:'AREA_TROUTのみ。未分類は除外。',size:'既知サイズのみ。大物閾値は設定しない。'},
    audit:{old:stats(old.map(t=>t.count)),detailN:detail.length,originalEventN:b.catches.length,collisions,invalidTimes,unresolved:[...new Set(old.filter(t=>t.key.startsWith('name:')).map(t=>t.label))],later:all.filter(t=>t.fishingDate>cutoff).length,otherStyles:group(all.filter(t=>t.fishingStyle!=='AREA_TROUT'),t=>t.fishingStyle??'UNKNOWN')},
    overall:stats(rows.map(t=>t.count)),year:group(rows,t=>t.fishingDate.slice(0,4)),month:group(rows,t=>t.fishingDate.slice(0,7)),season:group(rows,t=>season(t.fishingDate)),facility:group(rows,t=>t.label),facilityYear:byFacilityYear,facilitySeason:group(rows,t=>`${t.label}|${season(t.fishingDate)}`),monthFacility:group(rows,t=>`${t.fishingDate.slice(0,7)}|${t.label}`),
    sensitivity:group(years.flatMap(y=>{const a=rows.filter(r=>r.fishingDate.startsWith(y)),max=Math.max(...a.map(r=>r.count));let dropped=false;return a.filter(r=>{if(!dropped&&r.count===max){dropped=true;return false}return true})}),t=>t.fishingDate.slice(0,4)),adjusted,longestLowRun:maxRun,
    detail:{n:selected.length,caught:caught.length,lost:lost.length,recovery:events.length?caught.length/events.length:null,elapsed,hourly:hourly.filter(h=>h.exposureHours).map(h=>({...h,catchPerHour:h.catch/h.exposureHours})),stocking,
      size:{eventN:events.length,missing:events.filter(c=>c.fishSizeCm==null).length,caughtN:caught.length,caughtMissing:caught.filter(c=>c.fishSizeCm==null).length,known:stats(caught.filter(c=>c.fishSizeCm!=null).map(c=>c.fishSizeCm))},
      lure:group(events.map(c=>({count:c.resultType==='lost'?0:1,...c})),c=>c.lureName??'不明'),range:group(events.map(c=>({...c,count:c.resultType==='lost'?0:1})),c=>c.rangeLevel??'不明'),action:group(events.map(c=>({...c,count:c.resultType==='lost'?0:1})),c=>c.action??'不明'),
      temperature:{tripAirKnown:selected.filter(t=>t.temperatureC!=null).length,tripWaterKnown:selected.filter(t=>t.waterTemperatureC!=null).length,archiveHours:b.tripWeatherHours.filter(h=>selectedIds.has(h.tripId)).length,warning:'アーカイブは気温。水温への代用不可。'}}}
  await mkdir(outPath,{recursive:true})
  const file=join(outPath,'primary-frozen.json');await writeFile(file,JSON.stringify(result,null,2),{flag:'wx'})
  await writeFile(join(outPath,'primary-input-rows.json'),JSON.stringify(rows,null,2),{flag:'wx'})
  console.log(JSON.stringify({frozen:file,overall:result.overall,year:result.year,adjusted,sensitivity:result.sensitivity,detail:{n:selected.length,caught:caught.length,lost:lost.length,size:result.detail.size},audit:result.audit},null,2))
  return result
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'))) {
  const [h,b,out]=process.argv.slice(2);if(!h||!b||!out)throw Error('Usage: node scripts/analyze-history.mjs HISTORY BACKUP OUTPUT_DIRECTORY')
  await analyze(h,b,out)
}
