import type { LureExternalReference } from './lureExternalReferences'
import { rc56PanicraFocusCatalog } from './rc56PanicraFocusCatalog'

/** Exactly one reference per pair. Casting candidates currently return HTTP 202 challenges. */
export const panicraFocusExternalReferences: readonly LureExternalReference[] = rc56PanicraFocusCatalog.flatMap(t => t.colors.map(c => {
  const jh = c.sourceUrl.includes('fishing-shop-jh.com')
  return {
    manufacturerName: 'TIMON', seriesName: t.series, seriesAliases: t.seriesAliases, modelName: t.model, modelAliases: t.modelAliases,
    modelDetails: { weightG: t.weight, lengthMm: t.length }, colorName: c.name, colorAliases: c.aliases,
    sourceName: jh ? '城峰釣具店' : 'Fish Hook', sourceType: 'retailer' as const, checkedAt: '2026-12-07',
    evidenceUrl: c.sourceUrl, verificationBasis: 'TIMON公式のモデル別JANと販売店の型別・色別商品または公開variantを照合。旧パニクラとダッシュを区別。',
    product: { url: c.sourceUrl, verified: true, kind: 'individual-color' as const,
      conditionsEvidence: jh ? 'https://fishing-shop-jh.com/?mode=privacy' : 'https://www.fish-hook.net/policies/terms-of-service' },
  }
}))
