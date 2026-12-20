// Synthetic data only: no device backups, personal reports, or real fishing locations.
export function historyScenario() {
  return {format:'areavision-historical-review-import',version:1,
    historicalTrips:[
      {externalId:'synthetic:zero',fishingDate:'2024-04-14',fishingStyle:'AREA_TROUT',fishingAreaName:'Synthetic Pond',facilityIdCandidate:'missing:candidate',catchCount:0,recordGranularity:'summary',source:'synthetic-fixture',startedAt:null,endedAt:null,lostCount:null},
      {externalId:'synthetic:twenty',fishingDate:'2025-06-01',fishingStyle:'AREA_TROUT',fishingAreaName:'Synthetic Pond',catchCount:20,recordGranularity:'summary',source:'synthetic-fixture'},
    ],
    validation:{historicalTripCount:2,historicalCatchTotal:20},
    review:{reviewId:'synthetic-original',title:'Synthetic fixed review',asOf:'2026-12-19',periodStart:'2024-04-14',periodEnd:'2026-12-13',status:'snapshot',
      total:{n:3,total:21},annual:[{year:2024,n:1,total:0},{year:2025,n:1,total:20},{year:2026,n:1,total:1}],
      reviewNotes:[{topic:'本人の振り返り',text:'数以外の楽しさも記録する。'},{topic:'安全なテキスト',text:'<img src=x onerror=alert(1)> & <script>alert(1)</script>'}],
      limitations:['詳細不明の過去を推測しない。'],recentReferenceOnly:[{id:1,fishingDate:'2026-10-10',catchCount:999}],
    },
  }
}
export function historyBackupScenario() {
  return {format:'fishing-log-backup',version:2,exportedAt:'2026-12-19T00:00:00.000Z',data:{
    trips:[{id:1,fishingDate:'2026-10-10',fishingAreaName:'Synthetic Pond',fishingStyle:'AREA_TROUT',startedAt:'2026-10-09T23:30:00.000Z',endedAt:'2026-10-10T01:00:00.000Z'},
      {id:2,fishingDate:'2026-10-11',fishingAreaName:'Synthetic River',fishingStyle:'CHUBBING',startedAt:'2026-10-10T23:00:00.000Z',endedAt:'2026-10-11T00:00:00.000Z'}],
    catches:[{id:1,tripId:1,caughtAt:'2026-10-10T00:00:00.000Z',lureName:'Synthetic lure'},{id:2,tripId:1,caughtAt:'2026-10-10T00:30:00.000Z',resultType:'lost',lostDistance:'near'},{id:3,tripId:2,caughtAt:'2026-10-10T23:30:00.000Z'}],
    tripEvents:[],lureManufacturers:[],lureSeries:[],lureModels:[],lureVariants:[],myLures:[],
  }}
}
export function independentReviewScenario() {
  return {format:'fish-log-review-import',version:1,reviews:[{reviewId:'synthetic-independent',title:'Synthetic independent review',analyst:'Codex',kind:'independent',asOf:'2026-12-20',periodStart:'2024-04-14',periodEnd:'2026-12-13',dataScope:'Synthetic data only',definitions:['10匹以上'],limitations:['少数標本'],sources:['Synthetic fixture'],relatedReviewIds:['synthetic-original'],snapshot:{total:21,findings:'Frozen value'},annotations:[],revisions:[]},
    {reviewId:'synthetic-comparison',title:'Synthetic comparison review',analyst:'Codex',kind:'comparison',asOf:'2026-12-20',periodStart:'2024-04-14',periodEnd:'2026-12-13',dataScope:'Synthetic comparison',definitions:['Count'],limitations:['Synthetic'],sources:['Synthetic fixture'],relatedReviewIds:['synthetic-original','synthetic-independent'],snapshot:{comparisons:[{category:'一致',evidence:{n:3,total:21},experiment:'Record purpose'}]},annotations:[],revisions:[]}]}
}
