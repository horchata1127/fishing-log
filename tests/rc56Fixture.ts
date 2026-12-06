import { rc54Fixture } from './rc54Fixture'

/** Synthetic public catalog names/specifications only. No personal backup records. */
export function rc56Fixture() {
  const f = rc54Fixture()
  f.data.lureManufacturers.push({ id: 56001, name: 'TIMON' })
  f.data.lureSeries.push({ id: 56002, manufacturerId: 56001, name: 'PaniCra' }, { id: 56003, manufacturerId: 56001, name: 'Chibi PaniCra' })
  for (const [i, type, weight] of [[0, 'SR', 3], [1, 'MR', 3.3], [2, 'DR', 3.6], [3, 'DR-HF', 2.8]] as const) {
    f.data.lureModels.push({ id: 56100 + i, seriesId: 56002, name: `PaniCra ${type}`, category: 'クランク', lengthMm: 32, weightG: weight })
    f.data.lureVariants.push({ id: 56200 + i, modelId: 56100 + i, colorName: 'クリアー' })
  }
  for (const [i, type, weight] of [[0, 'SR', 1.4], [1, 'SR-SS', 1.5], [2, 'DR', 1.4], [3, 'DR-SS', 1.6]] as const) {
    f.data.lureModels.push({ id: 56300 + i, seriesId: 56003, name: `Chibi PaniCra ${type}`, category: 'クランク', lengthMm: 25, weightG: weight })
    for (const [j, colorName] of ['VIBESオリーブ', '霞オリーブ'].entries()) f.data.lureVariants.push({ id: 56400 + i * 2 + j, modelId: 56300 + i, colorName })
  }
  return f
}
