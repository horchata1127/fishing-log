import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { ledgerV13Schema } from '../ledgerV13Schema'

test('cached production app first opens a v13 database offline and preserves its records through v14 restore', async ({ context, page, request }, info) => {
  await request.post('/__test/version?v=A')
  await page.route('**/ledger-v13-seed.html', route => route.fulfill({ contentType: 'text/html', body: '<title>v13 fixture</title>' }))
  await page.goto('./ledger-v13-seed.html')
  await page.evaluate(async schema => {
    await new Promise<void>((resolve, reject) => {
      const opening = indexedDB.open('FishingLogDatabase', 130)
      opening.onerror = () => reject(opening.error)
      opening.onupgradeneeded = () => {
        const db = opening.result
        const shape = (field: string) => field.startsWith('[') ? field.slice(1, -1).split('+') : field
        for (const [name, definition] of Object.entries(schema)) {
          const [primary, ...indexes] = definition.split(', ')
          const store = db.createObjectStore(name, { keyPath: shape(primary!.replace(/^\+\+/, '')), autoIncrement: primary!.startsWith('++') })
          for (const index of indexes) {
            const key = index.replace(/^&/, '')
            store.createIndex(key, shape(key), { unique: index.startsWith('&') })
          }
        }
        opening.transaction!.objectStore('trips').add({
          id: 13, fishingDate: '2026-12-30', fishingAreaName: '工程1 移行テスト釣行', fishingStyle: 'OTHER',
          startedAt: new Date('2026-12-30T01:00:00Z'), endedAt: new Date('2026-12-30T02:00:00Z'),
        })
        opening.transaction!.objectStore('catches').add({
          id: 52, tripId: 13, caughtAt: new Date('2026-12-30T01:15:00Z'), lureName: 'Synthetic lure',
        })
        opening.transaction!.objectStore('historicalTrips').add({
          externalId: '13', fishingDate: '2025-12-30', fishingAreaName: '旧集計テスト', fishingStyle: 'OTHER',
          catchCount: 0, recordGranularity: 'summary', source: 'synthetic',
        })
      }
      opening.onsuccess = () => { opening.result.close(); resolve() }
    })
    await navigator.serviceWorker.register('./sw.js')
    await navigator.serviceWorker.ready
  }, ledgerV13Schema)

  await context.setOffline(true)
  const response = await page.goto('./')
  expect(response?.fromServiceWorker()).toBe(true)
  await expect(page.getByRole('button', { name: /工程1 移行テスト釣行/ })).toBeVisible()
  const state = await page.evaluate(() => new Promise<{ version: number; stores: string[] }>((resolve, reject) => {
    const opening = indexedDB.open('FishingLogDatabase')
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => {
      const db = opening.result
      resolve({ version: db.version, stores: Array.from(db.objectStoreNames) })
      db.close()
    }
  }))
  expect(state.version).toBe(140)
  expect(state.stores).toHaveLength(33)
  expect(state.stores).toEqual(expect.arrayContaining(['tripExpenses', 'gearPurchaseEvents', 'budgetSettings']))

  const download = async () => {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '📦 データをバックアップ', exact: true }).click(),
    ])
    const path = info.outputPath('synthetic-ledger.json')
    await file.saveAs(path)
    return JSON.parse(await readFile(path, 'utf8'))
  }
  const legacy = await download()
  expect(legacy.version).toBe(13)
  expect(legacy.data.catches).toEqual([expect.objectContaining({ id: 52, tripId: 13 })])
  expect(legacy.data.historicalTrips).toEqual([expect.objectContaining({ externalId: '13', catchCount: 0 })])
  const upgraded = structuredClone(legacy)
  upgraded.version = 14
  upgraded.data.tripExpenses = [
    { tripKind: 'detail', tripId: 13, permitYen: 500, updatedAt: '2027-01-01T00:00:00.000Z' },
    { tripKind: 'summary', tripId: '13', updatedAt: '2027-01-01T00:00:00.000Z', confirmedAt: '2027-01-01T00:00:00.000Z' },
  ]
  upgraded.data.gearPurchaseEvents = []
  upgraded.data.budgetSettings = []

  const restore = async (backup: unknown, accept = true) => {
    const confirmation = page.waitForEvent('dialog').then(async dialog => {
      expect(dialog.message()).toContain('現在の元帳がすべて消去される')
      await (accept ? dialog.accept() : dialog.dismiss())
    })
    await page.getByTestId('restore-backup').setInputFiles({
      name: 'synthetic-restore.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
    })
    await confirmation
    await expect(page.getByTestId('restore-backup')).toHaveValue('')
    await expect(page.getByRole('button', { name: /工程1 移行テスト釣行/ })).toBeVisible()
  }
  await restore(upgraded)
  await page.reload()
  const restored = await download()
  expect(restored.version).toBe(14)
  expect(restored.data.tripExpenses).toEqual(upgraded.data.tripExpenses)
  expect(restored.data.catches).toEqual(legacy.data.catches)
  await restore(legacy, false)
  expect((await download()).data.tripExpenses).toEqual(upgraded.data.tripExpenses)
  await restore(legacy)
  const replaced = await download()
  expect(replaced.version).toBe(13)
  expect(replaced.data.tripExpenses).toBeUndefined()
  expect(replaced.data.catches).toEqual(legacy.data.catches)
})
