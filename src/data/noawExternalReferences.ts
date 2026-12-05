import type { LureExternalReference } from './lureExternalReferences'
import { noawColors, noawModelAliases, noawSeriesAliases } from './rc55NoawCatalog'

export const noawExternalReferences: readonly LureExternalReference[] = noawColors.map(c => ({
  manufacturerName: 'RODIO CRAFT', seriesName: 'NOA-W', seriesAliases: noawSeriesAliases,
  modelName: 'NOA-W 2.4g', modelAliases: noawModelAliases, modelDetails: { weightG: 2.4, lengthMm: 24.5 },
  colorName: `#${c.code} ${c.name}`, colorCode: c.code,
  colorAliases: [c.name, ...c.aliases, ...c.aliases.map(a => `#${c.code} ${a}`)],
  product: { url: c.url, kind: 'individual-color', verified: true }, sourceName: c.sourceName,
  sourceType: 'retailer', checkedAt: '2026-12-05', evidenceUrl: c.url,
  verificationBasis: 'NOA-W 2.4g専用の商品名・番号・色名を複数販売店で照合。通常NOAの同番号とは別製品。外観・共有写真は流用しない。外部画像の許諾未確認につき既存SVGを表示する。',
}))
