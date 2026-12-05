import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { createHash } from 'node:crypto'
import { localTypeScript } from '../scripts/load-local-typescript.mjs'

test('RC53 preserves V12 records, applies atomically and is idempotent across export/import', async () => {
  const loader = await localTypeScript(), { db } = await loader.load('src/db/database.ts')
  try {
    const { rc43Fixture } = await loader.load('tests/rc43Fixture.ts')
    const { buildManifest, lureMasterManifest } = await loader.load('src/data/lureMasterManifest.ts')
    const { createLureMasterUpdater } = await loader.load('src/utils/lureMasterApply.ts')
    const { importBackup, createBackup } = await loader.load('src/utils/backup.ts')
    const { currentPhotoCatalog, resolveColorPhoto } = await loader.load('src/utils/lurePhotos.ts')
    const { resolveLureExternalReference } = await loader.load('src/utils/lureExternalCatalog.ts')
    const backupPath = process.env.LESLEY_DEVICE_BACKUP
    const fixture = rc43Fixture(); fixture.version = 12; fixture.data.areaMaps = []
    const input = backupPath ? await readFile(backupPath, 'utf8') : JSON.stringify(fixture)
    assert.equal(JSON.parse(input).version, 12)
    await importBackup({ text: async () => input })
    const original = await createBackup()
    const manifest = { ...lureMasterManifest, targets: lureMasterManifest.targets.filter(t => t.revisions.includes('RC53')), pending: [] }
    assert.equal(manifest.targets.length, 1)
    const updater = createLureMasterUpdater(db, manifest)
    const preview = await updater.preview()
    assert.deepEqual([preview.addedManufacturers, preview.addedSeries, preview.addedModels, preview.addedColors, preview.addedOwned, preview.heldColors], [0, 1, 1, 8, 0, 0])
    let inserts = 0
    const fail = () => { if (++inserts === 3) throw new Error('Synthetic failure') }
    db.lureVariants.hook('creating', fail)
    try { await assert.rejects(updater.apply(preview.comparisonToken)) }
    finally { db.lureVariants.hook('creating').unsubscribe(fail) }
    assert.equal((await updater.preview()).addedColors, 8)
    await updater.apply((await updater.preview()).comparisonToken)
    const applied = await createBackup()
    for (const [table, rows] of Object.entries(original.data)) {
      if (table === 'lureMasterImportHistory') continue
      for (const row of rows) assert.ok(applied.data[table].some(candidate => isDeepStrictEqual(row, candidate)), table)
    }
    for (const table of ['trips', 'catches', 'myLures', 'lureVisualProfiles']) assert.deepEqual(applied.data[table], original.data[table])
    const options = (await currentPhotoCatalog()).filter(o => o.seriesName === 'Lesley')
    assert.equal(options.length, 8)
    assert.deepEqual(options[0].modelDetails, { weightG: 1.6, lengthMm: 50, actionType: 'F', buoyancy: 'ハイフローティング', rattle: undefined })
    const links = await Promise.all(options.map(o => resolveColorPhoto(o)))
    assert.equal(new Set(links.map(l => l.externalProductUrl)).size, 8)
    assert.ok(links.every(l => !l.imageReference))
    assert.equal(resolveLureExternalReference({ ...options[0], modelDetails: { ...options[0].modelDetails, lengthMm: 55 } }), undefined)
    assert.equal(resolveLureExternalReference({ ...options[0], externalColorCode: '99' }), undefined)
    await importBackup({ text: async () => JSON.stringify(applied) })
    const repeated = await updater.preview()
    assert.deepEqual([repeated.addedSeries, repeated.addedModels, repeated.addedColors, repeated.retainedColors], [0, 0, 0, 8])
    await updater.apply(repeated.comparisonToken)
    const afterRepeat = await createBackup()
    for (const [table, rows] of Object.entries(applied.data)) if (table !== 'lureMasterImportHistory') assert.deepEqual(JSON.parse(JSON.stringify(afterRepeat.data[table])), JSON.parse(JSON.stringify(rows)))
    const summarize = m => ({ series: new Set(m.targets.map(t => `${t.manufacturer}/${t.series}`)).size, models: m.targets.length, colors: m.targets.reduce((n, t) => n + t.colors.length, 0) })
    const counts = b => Object.fromEntries(['lureManufacturers', 'lureSeries', 'lureModels', 'lureVariants'].map(t => [t, b.data[t].length]))
    const result = { standardBefore: summarize(buildManifest(true, true, false)), standardAfter: summarize(lureMasterManifest), importedBefore: counts(original), importedAfter: counts(applied), version: applied.version }
    console.log(JSON.stringify(result))
    if (backupPath) {
      assert.equal(await readFile(backupPath, 'utf8'), input)
      await writeFile('docs/rc53/LOCAL_BACKUP_VALIDATION.json', JSON.stringify({ ...result, sourceSha256: createHash('sha256').update(input).digest('hex'), originalRecordsPreserved: true, repeatedAdditions: 0 }, null, 2) + '\n')
    }
  } finally { db.close(); await db.delete(); await loader.close() }
})
