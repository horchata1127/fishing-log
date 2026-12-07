import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { localTypeScript } from '../scripts/load-local-typescript.mjs'

test('RC56 preserves all existing IDs/data, adds only missing FOCUS pairs, rolls back and survives V12 roundtrip', async () => {
  const loader = await localTypeScript(), { db } = await loader.load('src/db/database.ts')
  try {
    const { rc56Fixture } = await loader.load('tests/rc56Fixture.ts')
    const { lureMasterManifest, buildManifest } = await loader.load('src/data/lureMasterManifest.ts')
    const { createLureMasterUpdater } = await loader.load('src/utils/lureMasterApply.ts')
    const { importBackup, createBackup } = await loader.load('src/utils/backup.ts')
    const { currentPhotoCatalog, resolveColorPhoto } = await loader.load('src/utils/lurePhotos.ts')
    const path = process.env.RC56_DEVICE_BACKUP, input = path ? await readFile(path, 'utf8') : JSON.stringify(rc56Fixture())
    await importBackup({ text: async () => input })
    const pack = rc => ({ ...lureMasterManifest, targets: lureMasterManifest.targets.filter(t => t.revisions.includes(rc)), pending: [] })
    for (const rc of ['RC53', 'RC54', 'RC55']) { const u = createLureMasterUpdater(db, pack(rc)); await u.apply((await u.preview()).comparisonToken) }
    const before = await createBackup(), updater = createLureMasterUpdater(db, pack('RC56')), preview = await updater.preview({ includePurchases: true })
    assert.deepEqual([preview.addedManufacturers, preview.addedSeries, preview.addedModels, preview.addedColors, preview.retainedColors, preview.heldColors, preview.addedOwned, preview.photoColors], [0, 1, 6, 12, 8, 0, 0, 0])
    let inserts = 0
    const fail = () => { if (++inserts === 3) throw new Error('Synthetic RC56 failure') }
    db.lureVariants.hook('creating', fail)
    try { await assert.rejects(updater.apply(preview.comparisonToken)) } finally { db.lureVariants.hook('creating').unsubscribe(fail) }
    assert.equal((await updater.preview()).addedColors, 12)
    await updater.apply((await updater.preview()).comparisonToken)
    const after = await createBackup()
    for (const [table, rows] of Object.entries(before.data)) if (table !== 'lureMasterImportHistory') for (const row of rows) assert.ok(after.data[table].some(r => isDeepStrictEqual(r, row)), table)
    for (const table of ['trips', 'catches', 'myLures', 'lureVisualProfiles']) assert.deepEqual(after.data[table], before.data[table])
    const targets = pack('RC56').targets, options = (await currentPhotoCatalog()).filter(o => targets.some(t => t.model === o.modelName) && ['VIBESオリーブ', '霞オリーブ'].includes(o.colorName))
    assert.equal(options.length, 20)
    const links = await Promise.all(options.map(o => resolveColorPhoto(o)))
    assert.equal(new Set(links.map(l => l.externalProductUrl)).size, 20)
    for (const l of links) { assert.ok(l.externalProductUrl); assert.equal(l.imageReference, undefined); assert.equal(l.shared, undefined); assert.ok(!l.externalProductUrl.includes('jackall.co.jp')) }
    // Existing exporter chooses its compatible version from populated tables (V12 only with maps).
    assert.equal(after.version, before.version)
    await importBackup({ text: async () => JSON.stringify(after) })
    const again = await updater.preview()
    assert.deepEqual([again.addedModels, again.addedColors, again.retainedColors, again.heldColors], [0, 0, 20, 0])
    await updater.apply(again.comparisonToken)
    const repeated = await createBackup()
    for (const [table, rows] of Object.entries(after.data)) if (table !== 'lureMasterImportHistory') assert.deepEqual(JSON.parse(JSON.stringify(repeated.data[table])), JSON.parse(JSON.stringify(rows)))
    const counts = m => ({ series: new Set(m.targets.map(t => `${t.manufacturer}/${t.series}`)).size, models: m.targets.length, colors: m.targets.reduce((n,t) => n + t.colors.length, 0) })
    const dbCounts = b => Object.fromEntries(['lureManufacturers', 'lureSeries', 'lureModels', 'lureVariants', 'lureVisualProfiles'].map(t => [t, b.data[t].length]))
    const result = { fixture: path ? 'local V12 backup (no personal records copied)' : 'synthetic', standardBefore: counts(buildManifest(true,true,true,true,true,false)), standardAfter: counts(lureMasterManifest), before: dbCounts(before), after: dbCounts(after), preserved: true, repeatedAdditions: 0, version: after.version }
    if (path) { assert.equal(await readFile(path, 'utf8'), input); result.sourceSha256 = createHash('sha256').update(input).digest('hex') }
    await mkdir('docs/rc56', { recursive: true }); await writeFile(`docs/rc56/${path ? 'LOCAL_BACKUP' : 'CATALOG'}_VALIDATION.json`, JSON.stringify(result,null,2)+'\n')
    console.log(JSON.stringify(result))
  } finally { db.close(); await db.delete(); await loader.close() }
})

test('RC56 aliases reuse IDs without mixing legacy, FOCUS, FORODOX or model-specific numbers', async () => {
  const loader = await localTypeScript()
  try {
    const { rc56Fixture } = await loader.load('tests/rc56Fixture.ts')
    const { lureMasterManifest } = await loader.load('src/data/lureMasterManifest.ts')
    const { planLureMaster } = await loader.load('src/utils/lureMasterPlanner.ts')
    const { resolveLureExternalReference } = await loader.load('src/utils/lureExternalCatalog.ts')
    const manifest = { ...lureMasterManifest, targets: lureMasterManifest.targets.filter(t => t.revisions.includes('RC56')) }
    assert.equal(manifest.targets.length, 10); assert.equal(manifest.pending.filter(p => p.revision === 'RC56').length, 12)
    assert.ok(manifest.targets.every(t => t.colors.every(c => c.code === '' && c.purchase === 0 && !c.appearance && !c.imageUrl)))
    for (const series of ["PaniCra'", 'PaniCra´', 'パニクラダッシュ', 'パニクラ’']) {
      const s = rc56Fixture().data
      s.lureSeries.push({ id: 56900, manufacturerId: 56001, name: series })
      s.lureModels.push({ id: 56901, seriesId: 56900, name: `${series} SR`, weightG: 3, lengthMm: 32, category: 'クランク' })
      s.lureVariants.push({ id: 56902, modelId: 56901, colorName: 'ＶＩＢＥＳ オリーブ' }, { id: 56903, modelId: 56901, colorName: '霞 オリーブ' })
      const p = planLureMaster(s, {}, manifest)
      assert.deepEqual([p.addedModels,p.addedColors,p.retainedColors,p.heldColors], [5,10,10,0], series)
      const o = { manufacturerName:'TIMON', seriesName:series, modelName:`${series} SR`, colorName:'バイブスオリーブ', modelDetails:{weightG:3,lengthMm:32} }
      assert.ok(resolveLureExternalReference(o)); assert.equal(resolveLureExternalReference({...o, modelName:'PaniCra SR'}),undefined)
      assert.equal(resolveLureExternalReference({...o, colorName:'FORODOXオリーブ'}),undefined)
      assert.equal(resolveLureExternalReference({...o, modelDetails:{weightG:3.3,lengthMm:32}}),undefined)
    }
    const t = manifest.targets[0], base = rc56Fixture().data
    const hyphens = rc56Fixture().data
    hyphens.lureModels.find(m => m.name === 'Chibi PaniCra SR-SS').name = 'ちびパニクラ SR‐SS'
    assert.equal(planLureMaster(hyphens,{},manifest).retainedColors,8)
    base.lureSeries.push({ id: 56900, manufacturerId: 56001, name: "PaniCra'" })
    base.lureModels.push({ id:56901, seriesId:56900, name:t.model, weightG:3, lengthMm:32 })
    base.lureVariants.push({id:56902,modelId:56901,colorName:'バイブスオリーブ'})
    assert.equal(planLureMaster(base,{},manifest).retainedColors,9)
    base.lureModels.push({id:56903,seriesId:56900,name:t.model,weightG:3,lengthMm:32})
    assert.equal(planLureMaster(base,{},manifest).heldColors,2)
    const empty = rc56Fixture().data
    empty.lureModels = empty.lureModels.filter(m => m.seriesId !== 56003); empty.lureVariants = empty.lureVariants.filter(v => v.id < 56400)
    assert.equal(planLureMaster(empty,{},manifest).addedColors,20)
  } finally { await loader.close() }
})
