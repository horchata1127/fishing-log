import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { createHash } from 'node:crypto'
import { localTypeScript } from '../scripts/load-local-typescript.mjs'

test('RC54 independently adds Type2 and reviewed appearances, preserving Type1, Lesley and V12 data', async () => {
  const loader = await localTypeScript(), { db } = await loader.load('src/db/database.ts')
  try {
    const { rc54Fixture } = await loader.load('tests/rc54Fixture.ts')
    const { buildManifest, lureMasterManifest } = await loader.load('src/data/lureMasterManifest.ts')
    const { rc54KurunCatalog } = await loader.load('src/data/rc54KurunCatalog.ts')
    const { planLureMaster } = await loader.load('src/utils/lureMasterPlanner.ts')
    const { createLureMasterUpdater } = await loader.load('src/utils/lureMasterApply.ts')
    const { importBackup, createBackup } = await loader.load('src/utils/backup.ts')
    const { currentPhotoCatalog, resolveColorPhoto } = await loader.load('src/utils/lurePhotos.ts')
    const { resolveLureExternalReference } = await loader.load('src/utils/lureExternalCatalog.ts')
    const path = process.env.KURUN_DEVICE_BACKUP, input = path ? await readFile(path, 'utf8') : JSON.stringify(rc54Fixture())
    assert.equal(JSON.parse(input).version, 12)
    await importBackup({ text: async () => input })
    const pack = rc => ({ ...lureMasterManifest, targets: lureMasterManifest.targets.filter(t => t.revisions.includes(rc)), pending: [] })
    const lesley = createLureMasterUpdater(db, pack('RC53'))
    await lesley.apply((await lesley.preview()).comparisonToken)
    const original = await createBackup()
    const type1Before = (await currentPhotoCatalog()).filter(o => o.modelName === 'くるん タイプ1')
    assert.equal(type1Before.length, 13)
    const linksBefore = await Promise.all(type1Before.map(o => resolveColorPhoto(o)))
    const manifest = pack('RC54'), updater = createLureMasterUpdater(db, manifest)
    const preview = await updater.preview({ includePurchases: true })
    assert.deepEqual([preview.addedManufacturers, preview.addedSeries, preview.addedModels, preview.addedColors, preview.addedOwned, preview.photoColors], [0, 0, 1, 13, 0, 13])
    const empty = { lureManufacturers: [], lureSeries: [], lureModels: [], lureVariants: [], myLures: [], lureVisualProfiles: [] }
    assert.equal(planLureMaster(empty, {}, manifest).heldColors, 13)
    assert.equal(planLureMaster({ ...empty, lureManufacturers: [{ id: 1, name: 'SMITH' }] }, {}, manifest).heldColors, 13)
    let insert = 0
    const fail = () => { if (++insert === 3) throw new Error('Synthetic profile insertion failure') }
    db.lureVisualProfiles.hook('creating', fail)
    try { await assert.rejects(updater.apply(preview.comparisonToken, { includePurchases: true })) }
    finally { db.lureVisualProfiles.hook('creating').unsubscribe(fail) }
    assert.equal((await updater.preview()).addedColors, 13)
    await updater.apply((await updater.preview()).comparisonToken)
    const applied = await createBackup()
    for (const [table, rows] of Object.entries(original.data)) {
      if (table === 'lureMasterImportHistory') continue
      for (const row of rows) assert.ok(applied.data[table].some(candidate => isDeepStrictEqual(candidate, row)), table)
    }
    for (const table of ['trips', 'catches', 'myLures']) assert.deepEqual(applied.data[table], original.data[table])
    const type2 = (await currentPhotoCatalog()).filter(o => o.modelName === 'くるん タイプ2')
    assert.equal(type2.length, 13)
    const links = await Promise.all(type2.map(o => resolveColorPhoto(o)))
    assert.equal(links.filter(l => l.externalProductUrl.includes('?pid=')).length, 12)
    assert.ok(links.every(l => !l.imageReference))
    for (const option of type2) {
      const expected = rc54KurunCatalog[0].colors.find(c => c.label === option.colorName)
      const profile = applied.data.lureVisualProfiles.find(p => p.variantId === option.variantId)
      assert.deepEqual(profile.appearance, expected.appearance)
      assert.equal(profile.appearance.regions.back, undefined)
      assert.equal(option.modelDetails.weightG, 1.5); assert.equal(option.modelDetails.lengthMm, 45)
    }
    assert.deepEqual(await Promise.all((await currentPhotoCatalog()).filter(o => o.modelName === 'くるん タイプ1').map(o => resolveColorPhoto(o))), linksBefore)
    assert.equal(resolveLureExternalReference({ ...type2[0], modelDetails: { ...type2[0].modelDetails, weightG: 1.1 } }), undefined)
    assert.equal(resolveLureExternalReference({ ...type2[0], externalColorCode: '99' }), undefined)
    await importBackup({ text: async () => JSON.stringify(applied) })
    const again = await updater.preview()
    assert.deepEqual([again.addedModels, again.addedColors, again.photoColors, again.retainedColors], [0, 0, 0, 13])
    await updater.apply(again.comparisonToken)
    const repeated = await createBackup()
    for (const [table, rows] of Object.entries(applied.data)) if (table !== 'lureMasterImportHistory') assert.deepEqual(JSON.parse(JSON.stringify(repeated.data[table])), JSON.parse(JSON.stringify(rows)))
    const summary = m => ({ series: new Set(m.targets.map(t => `${t.manufacturer}/${t.series}`)).size, models: m.targets.length, colors: m.targets.reduce((n, t) => n + t.colors.length, 0) })
    const counts = b => Object.fromEntries(['lureManufacturers', 'lureSeries', 'lureModels', 'lureVariants', 'lureVisualProfiles'].map(t => [t, b.data[t].length]))
    const result = { standardBefore: summary(buildManifest(true, true, true, false)), standardAfter: summary(lureMasterManifest), importedBefore: counts(original), importedAfter: counts(applied), version: applied.version }
    console.log(JSON.stringify(result))
    if (path) { assert.equal(await readFile(path, 'utf8'), input); await writeFile('docs/rc54/LOCAL_BACKUP_VALIDATION.json', JSON.stringify({ ...result, sourceSha256: createHash('sha256').update(input).digest('hex'), originalRecordsPreserved: true, repeatedAdditions: 0 }, null, 2) + '\n') }
  } finally { db.close(); await db.delete(); await loader.close() }
})
