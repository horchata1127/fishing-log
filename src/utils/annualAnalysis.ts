import type { FishingTrip, HistoricalTrip, CatchRecord } from '../db/database'

export interface AnalysisTrip {
  key: string; date: string; facility: string; facilityKey: string; style: string; count: number; granularity: 'summary'|'detail'; detailId?: number; externalId?: string
}
export const tripSeason = (date: string) => ['冬','冬','春','春','春','夏','夏','夏','秋','秋','秋','冬'][Number(date.slice(5,7))-1] ?? '不明'
export function analysisTrips(detail: FishingTrip[], historical: HistoricalTrip[], catches: CatchRecord[], facilities: {id:string;name:string}[] = []): AnalysisTrip[] {
  const counts=new Map<number,number>()
  for(const c of catches) if(c.resultType!=='lost')counts.set(c.tripId,(counts.get(c.tripId)??0)+1)
  const facility = (t: { facilityId?: string; fishingAreaName?: string }) => ({
    facility: facilities.find(f => f.id === t.facilityId)?.name ?? t.fishingAreaName ?? '未設定',
    facilityKey: t.facilityId ?? (t.fishingAreaName ? 'name:' + t.fishingAreaName.normalize('NFKC').replace(/[\s・･]/g, '').toLocaleLowerCase('ja-JP') : 'unknown'),
  })
  return [
    ...detail.map(t=>({key:'detail:'+t.id,date:t.fishingDate,...facility(t),style:t.fishingStyle??'UNKNOWN',count:counts.get(t.id!)??0,granularity:'detail' as const,detailId:t.id})),
    ...historical.map(t=>({key:'summary:'+t.externalId,date:t.fishingDate,...facility(t),style:t.fishingStyle??'UNKNOWN',count:t.catchCount,granularity:'summary' as const,externalId:t.externalId})),
  ].sort((a,b)=>b.date.localeCompare(a.date)||a.key.localeCompare(b.key))
}
export function annualStats(rows: AnalysisTrip[]) {
  const a=rows.map(t=>t.count).sort((a,b)=>a-b),n=a.length,total=a.reduce((s,v)=>s+v,0)
  const q=(p:number)=>{if(!n)return null;const i=(n-1)*p,j=Math.floor(i);return a[j]!+(a[Math.ceil(i)]!-a[j]!)*(i-j)}
  const ten=a.filter(v=>v>=10).length,low=a.filter(v=>v<=4).length
  return {n,total,mean:n?total/n:null,median:q(.5),q1:q(.25),q3:q(.75),min:n?a[0]!:null,max:n?a[n-1]!:null,ten,low,twenty:a.filter(v=>v>=20).length,zero:a.filter(v=>v===0).length,tenRate:n?ten/n:null,lowRate:n?low/n:null}
}
export function groupAnalysis(rows: AnalysisTrip[], key: (t:AnalysisTrip)=>string) {
  return [...new Set(rows.map(key))].sort().map(label=>({label,...annualStats(rows.filter(t=>key(t)===label))}))
}
export function detailedAnalysis(trips: FishingTrip[], catches: CatchRecord[], selected: AnalysisTrip[]) {
  const ids=new Set(selected.filter(t=>t.granularity==='detail').map(t=>t.detailId))
  const events=catches.filter(c=>ids.has(c.tripId)),caught=events.filter(c=>c.resultType!=='lost'),lost=events.length-caught.length
  const hourly=Array.from({length:24},(_,hour)=>({hour,exposure:0,caught:0,lost:0,n:0}))
  let timedTrips=0,excludedEvents=0
  for(const t of trips.filter(t=>ids.has(t.id))){
    const start=new Date(t.startedAt).getTime(),end=t.endedAt?new Date(t.endedAt).getTime():NaN
    const rows=events.filter(c=>c.tripId===t.id)
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>366*86400000){excludedEvents+=rows.length;continue}
    timedTrips++
    const seen=new Set<number>()
    for(let a=start;a<end;){const next=Math.min(end,(Math.floor(a/3600000)+1)*3600000),hour=new Date(a+9*3600000).getUTCHours();hourly[hour]!.exposure+=(next-a)/3600000;seen.add(hour);a=next}
    for(const h of seen)hourly[h]!.n++
    for(const c of rows){const at=new Date(c.caughtAt).getTime();if(!Number.isFinite(at)||at<start||at>end){excludedEvents++;continue}const hour=new Date(Math.min(at,end-1)+9*3600000).getUTCHours();hourly[hour]![c.resultType==='lost'?'lost':'caught']++}
  }
  const groups=(key:(c:CatchRecord)=>string)=>[...new Set(events.map(key))].sort().map(label=>{
    const rows=events.filter(c=>key(c)===label),n=rows.length,caught=rows.filter(c=>c.resultType!=='lost').length
    return {label,n,caught,lost:n-caught,recovery:n?caught/n:null}
  })
  return {n:ids.size,eventN:events.length,caught:caught.length,lost,recovery:events.length?caught.length/events.length:null,timedTrips,excludedEvents,
    hourly:hourly.filter(h=>h.exposure>0).map(h=>({...h,rate:h.caught/h.exposure})),
    lures:groups(c=>c.lureName||'不明'),ranges:groups(c=>c.rangeLevel||'不明'),actions:groups(c=>c.action||'不明'),
    sizeKnown:caught.filter(c=>c.fishSizeCm!==undefined).length,sizeMissing:caught.filter(c=>c.fishSizeCm===undefined).length}
}
