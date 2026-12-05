import type { VisualAppearance } from '../db/database'
import { rc33Catalog } from './rc33Catalog'

export const kurunOfficialUrl = 'https://www.smith.jp/product/trout/kurun/kurun.html'
// Individually compared with the official chart and available Type2 retailer photos, 2026-12-05.
// #08's retailer page returns 404; the official chart itself depicts Type2's two weights.
// Palette/attributes describe the visible face only. No purchases or hidden-face guesses.
export const kurunType2Colors = [
  ['01', 'FLピンク', '193262132', ['pink'], ['fluorescent']],
  ['02', 'クリアーピンクBP', '193262179', ['pink'], ['transparent']],
  ['03', 'FLレッドピンク', '193262190', ['red', 'pink'], ['fluorescent']],
  ['04', 'クリアーレッド', '193262198', ['red'], ['transparent']],
  ['05', 'FLチャート', '193262204', ['chartreuse'], ['fluorescent']],
  ['06', 'クリアーチャート', '193262210', ['chartreuse'], ['transparent']],
  ['07', 'FLライムチャート', '193262216', ['lime'], ['fluorescent']],
  ['08', 'カラシ', '193262221', ['mustard'], []],
  ['09', 'クリアーオリーブ', '193262230', ['olive'], ['transparent']],
  ['10', 'マットクリアーブラウン', '193262237', ['brown'], ['transparent', 'matte']],
  ['11', 'マットブラウン', '193262244', ['brown'], ['matte']],
  ['12', 'オリーブドラブ', '193262250', ['olive'], []],
  ['13', 'マットブラック', '193262256', ['black'], ['matte']],
] as const

const type1 = rc33Catalog.find(t => t.manufacturer === 'SMITH' && t.model === 'くるん タイプ1')!
export const rc54KurunCatalog = [{
  manufacturer: 'SMITH', manufacturerAliases: ['スミス'], series: 'くるん', seriesAliases: [],
  model: 'くるん タイプ2', modelAliases: ['くるん タイプⅡ', 'くるん タイプII', 'くるん Type 2', 'くるん Type2', 'KURUN Type II', 'KURUN Type2'],
  category: type1.category, length: 45, weight: 1.5, productVerified: true, allowNewModel: true,
  sourceUrl: kurunOfficialUrl,
  colors: kurunType2Colors.map(([code, name, pid, colors, attributes]) => {
    const reviewed: VisualAppearance = { version: 1, paletteVersion: 1, layout: 'spoon', regions: {
      front: { colors: [...colors], attributes: [...attributes] },
    } }
    const existing = type1.colors.find(c => c.code === code && c.name === name)
    // Only identical reviewed appearance data is reused. #03 needs both red and pink for Type2.
    const appearance = existing?.appearance && JSON.stringify(existing.appearance) === JSON.stringify(reviewed)
      ? structuredClone(existing.appearance) : reviewed
    const retailerUrl = code === '08' ? '' : `https://www.fishing-shop-jh.com/?pid=${pid}`
    return { code, name, label: `${code} ${name}`, aliases: [], colorClass: 'standard',
      sourceTier: 'manufacturer', sourceUrl: retailerUrl || kurunOfficialUrl,
      manufacturerUrl: kurunOfficialUrl, retailerUrl,
      verified: true, appearance, imageUrl: `https://www.smith.jp/product/trout/kurun/c_${code}.png`,
    }
  }),
}]
