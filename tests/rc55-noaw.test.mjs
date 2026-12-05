import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { localTypeScript } from '../scripts/load-local-typescript.mjs'

test('RC55 preserves V12, Lesley, Kurun and ordinary NOA, with atomic/idempotent NOA-W additions', async () => {
  const loader = await localTypeScript(), { db } = await loader.load('src/db/database.ts')
  try {
    const { rc54Fixture } = await loader.load('tests/rc54Fixture.ts')
    const { buildManifest, lureMasterManifest } = await loader.load('src/data/lureMasterManifest.ts')
    const { createLureMasterUpdater } = await loader.load('src/utils/lureMasterApply.ts')
    const { importBackup, createBackup } = await loader.load('src/utils/backup.ts')
    const { currentPhotoCatalog, resolveColorPhoto } = await loader.load('src/utils/lurePhotos.ts')
    const { isNoaOption, sharedColorForOption } = await loader.load('src/utils/noaPhotoCatalog.ts')
    const { planLureMaster } = await loader.load('src/utils/lureMasterPlanner.ts')
    const { resolveLureExternalReference } = await loader.load('src/utils/lureExternalCatalog.ts')
    const path = process.env.NOAW_DEVICE_BACKUP, input = path ? await readFile(path, 'utf8') : JSON.stringify(rc54Fixture())
    assert.equal(JSON.parse(input).version, 12)
    await importBackup({ text: async () => input })
    const pack = rc => ({ ...lureMasterManifest, targets: lureMasterManifest.targets.filter(t => t.revisions.includes(rc)), pending: [] })
    for (const rc of ['RC53', 'RC54']) { const u = createLureMasterUpdater(db, pack(rc)); await u.apply((await u.preview()).comparisonToken) }
    const original = await createBackup(), manifest = pack('RC55'), updater = createLureMasterUpdater(db, manifest)
    const oldOptions = await currentPhotoCatalog(), oldLinks = await Promise.all(oldOptions.map(o => resolveColorPhoto(o)))
    const preview = await updater.preview({ includePurchases: true })
    assert.deepEqual([preview.addedManufacturers, preview.addedSeries, preview.addedModels, preview.addedColors, preview.addedOwned, preview.photoColors], [0, 1, 1, 6, 0, 0])
    let inserts = 0
    const fail = () => { if (++inserts === 3) throw new Error('Synthetic insertion failure') }
    db.lureVariants.hook('creating', fail)
    try { await assert.rejects(updater.apply(preview.comparisonToken, { includePurchases: true })) }
    finally { db.lureVariants.hook('creating').unsubscribe(fail) }
    assert.equal((await updater.preview()).addedColors, 6)
    await updater.apply((await updater.preview()).comparisonToken)
    const applied = await createBackup()
    for (const [table, rows] of Object.entries(original.data)) {
      if (table === 'lureMasterImportHistory') continue
      for (const row of rows) assert.ok(applied.data[table].some(candidate => isDeepStrictEqual(candidate, row)), table)
    }
    for (const table of ['trips', 'catches', 'myLures', 'lureVisualProfiles']) assert.deepEqual(applied.data[table], original.data[table])
    const options = (await currentPhotoCatalog()).filter(o => o.seriesName === 'NOA-W')
    assert.equal(options.length, 6)
    for (const o of options) {
      assert.equal(isNoaOption(o), false); assert.equal(sharedColorForOption(o), undefined)
      const link = await resolveColorPhoto(o)
      assert.ok(link.externalProductUrl); assert.equal(link.imageReference, undefined); assert.equal(link.shared, undefined)
    }
    for (const modelName of ['NOA W 2.4g', 'NOAW 2.4g', 'NOA-W 2.4g', 'NOA‐W 2.4g']) {
      const misplaced = { ...options[0], seriesName: 'NOA', modelName }
      assert.equal(isNoaOption(misplaced), false); assert.equal(sharedColorForOption(misplaced), undefined)
      assert.equal((await resolveColorPhoto(misplaced))?.imageReference, undefined)
    }
    assert.equal(new Set((await Promise.all(options.map(o => resolveColorPhoto(o)))).map(l => l.externalProductUrl)).size, 6)
    assert.deepEqual(await Promise.all(oldOptions.map(o => resolveColorPhoto(o))), oldLinks)
    assert.equal(resolveLureExternalReference({ ...options[0], modelName: 'NOA 2.4g' }), undefined)
    assert.equal(resolveLureExternalReference({ ...options[0], externalColorCode: '99' }), undefined)
    assert.equal(resolveLureExternalReference({ ...options[0], modelDetails: { ...options[0].modelDetails, weightG: 1.8 } }), undefined)
    assert.equal(await db.sharedLureColors.count(), 0)

    const target = manifest.targets[0], parent = original.data.lureSeries.find(s => s.name === 'NOA'), maker = original.data.lureManufacturers.find(m => m.name === 'RODIO CRAFT')
    const seed = (seriesName, modelName, modelDetails = {}) => ({ ...structuredClone(original.data),
      lureSeries: [...original.data.lureSeries, { id: 900001, manufacturerId: maker.id, name: seriesName }],
      lureModels: [...original.data.lureModels, { id: 900002, seriesId: 900001, name: modelName, weightG: 2.4, lengthMm: 24.5, ...modelDetails }],
      lureVariants: [...original.data.lureVariants, ...target.colors.map((c, i) => ({ id: 900010 + i, modelId: 900002, colorName: c.code === '80' ? '#80 No.3' : c.label }))],
    })
    for (const [series, model] of [['NOA-W', 'NOA-W 2.4g'], ['NOA W', 'ＮＯＡＷ ２．４ｇ'], ['ノアダブル', 'ノア ダブル 2.4g'], ['ノア-W', 'NOA‐W 2.4g'], ['NOAW', 'NOA-W']]) {
      const snapshot = seed(series, model), p = planLureMaster(snapshot, {}, manifest)
      assert.deepEqual([p.addedSeries, p.addedModels, p.addedColors, p.retainedColors, p.heldColors], [0, 0, 0, 6, 0], `${series}/${model}`)
      const option = { ...options[0], seriesName: series, modelName: model }
      assert.ok(resolveLureExternalReference(option), `${series}/${model} link`)
    }
    for (const details of [{ weightG: undefined }, { weightG: 1.8 }, { lengthMm: undefined }, { lengthMm: 30 }]) assert.equal(planLureMaster(seed('NOA-W', 'NOA-W', details), {}, manifest).heldColors, 6)
    const misplaced = seed('NOA-W', 'NOAW 2.4g'); misplaced.lureModels.at(-1).seriesId = parent.id; misplaced.lureSeries.pop()
    assert.deepEqual([planLureMaster(misplaced, {}, manifest).heldColors, planLureMaster(misplaced, {}, manifest).addedColors], [6, 0])
    const duplicate = seed('NOA-W', 'NOAW 2.4g'); duplicate.lureModels.push({ ...duplicate.lureModels.at(-1), id: 999999 })
    assert.equal(planLureMaster(duplicate, {}, manifest).heldColors, 6)
    const ordinary = structuredClone(original.data)
    ordinary.lureModels.push({ id: 900002, seriesId: parent.id, name: 'NOA 2.4g', weightG: 2.4 })
    assert.equal(planLureMaster(ordinary, {}, manifest).addedModels, 1)

    await importBackup({ text: async () => JSON.stringify(applied) })
    const again = await updater.preview()
    assert.deepEqual([again.addedSeries, again.addedModels, again.addedColors, again.retainedColors], [0, 0, 0, 6])
    await updater.apply(again.comparisonToken)
    const repeated = await createBackup()
    for (const [table, rows] of Object.entries(applied.data)) if (table !== 'lureMasterImportHistory') assert.deepEqual(JSON.parse(JSON.stringify(repeated.data[table])), JSON.parse(JSON.stringify(rows)))
    const summary = m => ({ series: new Set(m.targets.map(t => `${t.manufacturer}/${t.series}`)).size, models: m.targets.length, colors: m.targets.reduce((n, t) => n + t.colors.length, 0) })
    const counts = b => Object.fromEntries(['lureManufacturers', 'lureSeries', 'lureModels', 'lureVariants', 'lureVisualProfiles'].map(t => [t, b.data[t].length]))
    const result = { standardBefore: summary(buildManifest(true, true, true, true, false)), standardAfter: summary(lureMasterManifest), importedBefore: counts(original), importedAfter: counts(applied), version: applied.version }
    console.log(JSON.stringify(result))
    if (path) { assert.equal(await readFile(path, 'utf8'), input); await writeFile('docs/rc55/LOCAL_BACKUP_VALIDATION.json', JSON.stringify({ ...result, sourceSha256: createHash('sha256').update(input).digest('hex'), originalRecordsPreserved: true, repeatedAdditions: 0 }, null, 2) + '\n') }
  } finally { db.close(); await db.delete(); await loader.close() }
})
