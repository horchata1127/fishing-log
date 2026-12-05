import type { LureExternalReference } from './lureExternalReferences'
import { rc53LesleyCatalog } from './rc53LesleyCatalog'

const target = rc53LesleyCatalog[0]!
export const lesleyExternalReferences: readonly LureExternalReference[] = target.colors.map(c => ({
  manufacturerName: target.manufacturer, seriesName: target.series, modelName: target.model,
  modelDetails: { weightG: target.weight, lengthMm: target.length, actionType: target.actionType, buoyancy: target.buoyancy },
  colorName: c.label, colorCode: c.code, colorAliases: [c.name, ...c.aliases],
  product: { url: c.sourceUrl, verified: true, kind: 'individual-color' },
  sourceName: 't-Route', sourceType: 'retailer', checkedAt: '2026-12-05', evidenceUrl: c.sourceUrl,
  verificationBasis: '商品JSONのメーカー・モデル・50mm・1.6g・ハイフロート、色番号・色名・variant IDを商品ページとカラーチャートで照合。画像の外部表示許諾は未確認のため画像は登録しない。',
}))
