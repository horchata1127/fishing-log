import type { LureExternalReference } from './lureExternalReferences'
import { rc54KurunCatalog } from './rc54KurunCatalog'

const target = rc54KurunCatalog[0]!
export const kurunExternalReferences: readonly LureExternalReference[] = target.colors.map(c => ({
  manufacturerName: target.manufacturer, seriesName: target.series, modelName: target.model,
  modelDetails: { weightG: target.weight, lengthMm: target.length }, colorName: c.label, colorCode: c.code,
  colorAliases: [c.name], product: { url: c.sourceUrl, verified: true, kind: c.retailerUrl ? 'individual-color' : 'model-color-list',
    conditionsEvidence: c.retailerUrl ? 'https://www.fishing-shop-jh.com/?mode=sk' : 'https://www.smith.jp/html/201308-attetion.html' },
  sourceName: c.retailerUrl ? '城峰釣具店' : 'SMITH', sourceType: c.retailerUrl ? 'retailer' : 'manufacturer', checkedAt: '2026-12-05', evidenceUrl: c.sourceUrl,
  verificationBasis: c.retailerUrl
    ? '公式製品仕様・13色共通チャートと、城峰のType2・1.5g・45mm・番号・色名・パッケージ写真を個別照合。タイプ1のURLを流用しない。画像埋め込み許諾は未確認のためSVG外観を表示する。'
    : '公式ページでタイプ2の45mm・1.5gと08カラシを確認。共通色見本は2個のウエイト付き。城峰の08商品は404のため登録せず、両タイプ掲載の公式ページへリンクする。画像埋め込み許諾は未確認。',
}))
