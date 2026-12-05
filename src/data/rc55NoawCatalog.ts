/** NOA-W only: retailer-reviewed 2026-12-05. Never inherit ordinary NOA appearance/photos or ownership. */
export const noawSourceUrl = 'https://www.backlash.co.jp/item/4573151263984/'
export const noawSeriesAliases = ['NOA W', 'NOAW', 'ノアW', 'ノア-W', 'ノア W', 'ノアダブル', 'ノア ダブル']
export const noawModelAliases = [
  'NOA W 2.4g', 'NOAW 2.4g', 'NOA‐W 2.4g', 'NOA–W 2.4g', 'NOA−W 2.4g',
  'ノアW 2.4g', 'ノア-W 2.4g', 'ノア ダブル 2.4g', 'NOA ダブル 2.4g', 'NOA-W（ノア ダブル）2.4g',
  'NOA-W', 'NOA W', 'NOAW', 'ノアW', 'ノア ダブル',
]
export const noawColors = [
  { code: '01', name: 'ゴールド', aliases: [], jan: '4573151263984', sourceName: '城峰釣具店', url: 'https://www.fishing-shop-jh.com/?pid=177236084' },
  { code: '02', name: 'シルバー', aliases: [], jan: '4573151263991', sourceName: '城峰釣具店', url: 'https://www.fishing-shop-jh.com/?pid=177236087' },
  { code: '80', name: 'N.03', aliases: ['No.3', 'N.O3', 'N.O 3', 'N 03'], jan: '4573151264004', sourceName: 'タックル オール★スター', url: 'https://tackleallstar.com/products/4573151264004' },
  { code: '82', name: '2014ノブカラー', aliases: [], jan: '4573151264011', sourceName: 'タックル オール★スター', url: 'https://tackleallstar.com/products/4573151264011' },
  { code: '93', name: '2018松本カラー', aliases: [], jan: '4573151264028', sourceName: '城峰釣具店', url: 'https://www.fishing-shop-jh.com/?pid=177236108' },
  { code: '94', name: '2019早乙女カラー', aliases: [], jan: '4573151264035', sourceName: 'タックル オール★スター', url: 'https://tackleallstar.com/products/4573151264035' },
] as const

export const rc55NoawCatalog = [{
  manufacturer: 'RODIO CRAFT', manufacturerAliases: ['ロデオクラフト', 'RodioCraft'],
  series: 'NOA-W', seriesAliases: noawSeriesAliases, model: 'NOA-W 2.4g', modelAliases: noawModelAliases,
  category: 'スプーン', weight: 2.4, length: 24.5,
  productVerified: true, allowNewModel: true, sourceUrl: noawSourceUrl,
  colors: noawColors.map(c => ({ code: c.code, name: c.name, label: `#${c.code} ${c.name}`,
    aliases: [...c.aliases, ...c.aliases.map(a => `#${c.code} ${a}`)], jan: c.jan,
    colorClass: 'standard', sourceTier: 'retailer', verified: true, sourceUrl: c.url,
  })),
}]
