/** Retailer color chart + product variants reviewed 2026-12-05; no inferred colors or ownership. */
export const lesleyProductUrl = 'https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf'
export const lesleyColors = [
  { code: '01', name: 'クリアー', aliases: ['クリア'], variant: '68170365370582' },
  { code: '02', name: 'トメノ神', aliases: [], variant: '68170365403350' },
  { code: '03', name: 'ゴルオリ', aliases: [], variant: '68170365436118' },
  { code: '04', name: 'タケハニーシルバー', aliases: ['タケハニシルバー'], variant: '68170365468886' },
  { code: '05', name: 'きかいだーB', aliases: [], variant: '68170365501654' },
  { code: '06', name: 'シルバーバックタケゴリ', aliases: [], variant: '68170365534422' },
  { code: '07', name: 'ノブワカサギ', aliases: [], variant: '68170365567190' },
  { code: '08', name: 'コパーブラウン', aliases: [], variant: '68170365599958' },
] as const

export const rc53LesleyCatalog = [{
  manufacturer: 'RODIO CRAFT', manufacturerAliases: ['ロデオクラフト', 'RodioCraft'],
  series: 'Lesley', seriesAliases: ['レスリー'],
  model: 'Lesley 50HF', modelAliases: ['レスリー50HF', 'レスリー50 HF', 'Lesley50 HF'],
  category: 'ミノー', length: 50, actionType: 'F' as const, buoyancy: 'ハイフローティング',
  // Independently listed by t-Route and Trout Island, not inferred from the model name.
  weight: 1.6, productVerified: true, allowNewModel: true, sourceUrl: lesleyProductUrl,
  colors: lesleyColors.map(c => ({
    code: c.code, name: c.name, label: `#${c.code} ${c.name}`, aliases: [...c.aliases],
    colorClass: 'standard', sourceTier: 'retailer', verified: true,
    sourceUrl: `${lesleyProductUrl}?variant=${c.variant}`,
  })),
}]
