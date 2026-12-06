/** FOCUS supervision only. JANs checked per model on TIMON and retailer pages, 2026-12-07.
 * Retailer option numbers are not manufacturer color codes; leave code empty.
 * Never alias a dash model to an unmarked legacy PaniCra model.
 */
export const panicraFocusNames = ['VIBESオリーブ', '霞オリーブ'] as const
export const panicraFocusModels = [
  { series: "PaniCra'", model: "PaniCra' SR", type: 'SR', weight: 3, length: 32, jans: ['4525807316162', '4525807316179'], pids: ['188051493', ''], variants: ['50169910067504', '50169910100272'] },
  { series: "PaniCra'", model: "PaniCra' MR", type: 'MR', weight: 3.4, length: 32, jans: ['4525807316315', '4525807316322'], pids: ['188051782', '188051819'], variants: ['50169910559024', '50169910591792'] },
  { series: "PaniCra'", model: "PaniCra' DR", type: 'DR', weight: 3.6, length: 32, jans: ['4525807316469', '4525807316476'], pids: ['188052213', '188052214'], variants: ['50169911050544', '50169911083312'] },
  { series: "PaniCra'", model: "PaniCra' DR-HF", type: 'DR-HF', weight: 2.9, length: 32, jans: ['4525807316612', '4525807316629'], pids: ['188052428', '188052435'], variants: ['50249272000816', '50249272033584'] },
  { series: "PaniCra'", model: "PaniCra' DR Rattle", type: 'DR Rattle', weight: 3.2, length: 32, jans: ['4525807316766', '4525807316773'], pids: ['188052977', '188052981'], variants: ['50354333221168', '50354333253936'] },
  { series: "PaniCra'", model: "PaniCra' DDR", type: 'DDR', weight: 3.8, length: 32, jans: ['4525807279467', '4525807285918'], pids: ['188052791', '188052795'], variants: ['50354333778224', '50354333810992'] },
  { series: 'Chibi PaniCra', model: 'Chibi PaniCra SR', type: 'SR', weight: 1.4, length: 25, jans: ['4525807340242', '4525807340259'], pids: [], variants: ['68489952133424', '68490117873968'] },
  { series: 'Chibi PaniCra', model: 'Chibi PaniCra SR-SS', type: 'SR-SS', weight: 1.5, length: 25, jans: ['4525807340266', '4525807340273'], pids: [], variants: ['68489953050928', '68490117906736'] },
  { series: 'Chibi PaniCra', model: 'Chibi PaniCra DR', type: 'DR', weight: 1.4, length: 25, jans: ['4525807340280', '4525807340297'], pids: [], variants: ['68490117939504', '68490117972272'] },
  { series: 'Chibi PaniCra', model: 'Chibi PaniCra DR-SS', type: 'DR-SS', weight: 1.6, length: 25, jans: ['4525807340303', '4525807340310'], pids: [], variants: ['68490118005040', '68490118037808'] },
]
export const panicraDashSeriesAliases = ["PaniCra´", 'PaniCra′', 'PaniCra’', 'パニクラ\'', 'パニクラ´', 'パニクラ′', 'パニクラ’', 'パニクラダッシュ', 'パニクラ ダッシュ']
export const panicraFocusOfficial = (dash: boolean) => `https://www.jackall.co.jp/timon/products/lure/crank/${dash ? 'panicra' : 'chibi_panicra'}/`
export const panicraFocusRetailer = (dash: boolean) => `https://www.fish-hook.net/products/${dash ? 'timon-panicra-dash-series' : 'timon-focus-chibi-panicra'}`
export const rc56PanicraFocusCatalog = panicraFocusModels.map(m => {
  const dash = m.series === "PaniCra'"
  const aliases = dash ? [m.model, ...panicraDashSeriesAliases.map(s => `${s} ${m.type}`),
    ...(m.type === 'DR Rattle' ? ["PaniCra'", ...panicraDashSeriesAliases].map(s => `${s} DRラトル`) : [])]
    : [m.model, `ちびパニクラ ${m.type}`, `ちびパニクラ${m.type}`, `ちび パニクラ${m.type}`]
  return {
    manufacturer: 'TIMON', manufacturerAliases: ['ティモン', 'JACKALL(TIMON)'], series: m.series,
    seriesAliases: dash ? panicraDashSeriesAliases : ['ちびパニクラ', 'ちび パニクラ'], model: m.model,
    modelAliases: [...new Set(aliases.flatMap(a => [a, ...['‐', '‑', '–', '−'].map(h => a.replaceAll('-', h))]))],
    category: 'クランク', weight: m.weight, length: m.length, productVerified: true, allowNewModel: true,
    sourceUrl: panicraFocusOfficial(dash),
    colors: panicraFocusNames.map((name, i) => {
      const number = dash ? 14 + i : 1 + i
      return { name, code: '', label: name, aliases: [name, ...(i === 0 ? ['バイブスオリーブ', 'VIBES オリーブ', 'VIBESｵﾘｰﾌﾞ'] : ['霞 オリーブ', '霞ｵﾘｰﾌﾞ']),
        `#${number} ${name}`, ...(i === 0 ? [`#${number} バイブスオリーブ`] : [])],
      jan: m.jans[i]!, colorClass: 'standard', sourceTier: 'retailer', verified: true,
      manufacturerUrl: panicraFocusOfficial(dash),
      sourceUrl: m.pids[i] ? `https://www.fishing-shop-jh.com/?pid=${m.pids[i]}` : `${panicraFocusRetailer(dash)}?variant=${m.variants[i]}` }
    }),
  }
})

export const rc56PanicraFocusPending = [
  ...['PaniCra SR', 'PaniCra MR', 'PaniCra DR', 'PaniCra DR-HF', 'PaniCra DR Rattle', 'PaniCra DR-F Rodio Ver.', 'Chibi PaniCra', 'KIBIpani MR', 'KIBIpani MR-SS', 'MICRO PANICRA MR-F Rattle', 'MICRO PANICRA MR-SS', 'FlaPani'].map(name => ({
    series: 'TIMON パニクラ派生', name,
    reason: name === 'Chibi PaniCra' ? 'SR/DR等の型式が未特定。既存IDを保持し、型別FOCUSカラーを流用しない。'
      : 'VIBESオリーブ／霞オリーブの当該モデルでの展開を確認できず保留。ダッシュ・ちびパニクラやFORODOXから流用しない。',
  })),
]
