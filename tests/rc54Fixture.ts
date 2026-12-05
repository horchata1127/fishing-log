import { rc43Fixture } from './rc43Fixture'
import { rc33Catalog } from '../src/data/rc33Catalog'
import { visualIdentityForVariant, visualNaturalKey } from '../src/db/database'

export function rc54Fixture() {
  const source = rc43Fixture(), type1 = rc33Catalog.find(t => t.model === 'くるん タイプ1')!
  const maker = { id: 8001, name: 'SMITH' }, series = { id: 8002, manufacturerId: maker.id, name: 'くるん' }
  const model = { id: 8003, seriesId: series.id, name: type1.model, weightG: 1.1, lengthMm: 45, category: type1.category }
  source.data.lureManufacturers.push(maker); source.data.lureSeries.push(series); source.data.lureModels.push(model)
  const variants = type1.colors.map((c, i) => ({ id: 8100 + i, modelId: model.id, colorName: `${c.code} ${c.name}` }))
  source.data.lureVariants.push(...variants)
  const identity = visualIdentityForVariant(variants[0]!, model, series, maker)
  // Deliberately user-edited Type1 appearance must never become Type2's catalog appearance.
  source.data.lureVisualProfiles.push({ id: '54000000-0000-4000-8000-000000000001', variantId: variants[0]!.id,
    identity, naturalKey: visualNaturalKey(identity), appearance: { version: 1, paletteVersion: 1, layout: 'spoon',
      regions: { front: { colors: ['brown'], attributes: ['matte'] } } }, origin: 'user', userEdited: true, confirmed: true,
    revision: 4, updatedAt: '2026-12-05T00:00:00.000Z' } as any)
  return { ...source, version: 12, data: { ...source.data, areaMaps: [] } }
}
