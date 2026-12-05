import { test, expect, chromium } from '@playwright/test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rc43Fixture } from '../rc43Fixture'
import { offlineReady, offlineState, origin, url } from './masterCatalogRegression'
import { checkMaster, applyMaster, masterHome } from '../masterUiHelpers'

test('RC53 offline cold start applies once and displays eight links with SVG fallback', async ({}, info) => {
  await fetch(`${origin}/__test/version?v=A`, { method: 'POST' })
  const profile = await mkdtemp(join(tmpdir(), 'fishing-rc53-'))
  const launch = (offline = false) => chromium.launchPersistentContext(profile, { offline, serviceWorkers: 'allow', viewport: info.project.name.includes('mobile') ? { width: 390, height: 844 } : { width: 1280, height: 800 }, locale: 'ja-JP' })
  let context = await launch()
  try {
    let page = context.pages()[0]!
    await page.goto(url); await offlineReady(page)
    page.on('dialog', d => d.accept())
    await page.getByTestId('restore-backup').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rc43Fixture())) })
    await expect(page.getByRole('main')).not.toHaveAttribute('inert')
    await expect.poll(async () => (await offlineState(page)).catches!.length).toBe(1)
    const before = await offlineState(page)
    await context.close(); context = await launch(true); page = context.pages()[0]!
    await page.goto(url)
    await checkMaster(page); await applyMaster(page)
    const saved = await offlineState(page)
    expect(saved.catches).toEqual(before.catches); expect(saved.myLures).toEqual(before.myLures)
    const model = saved.lureModels!.find(m => m.name === 'Lesley 50HF')!
    expect(saved.lureVariants!.filter(v => v.modelId === model.id)).toHaveLength(8)
    await checkMaster(page); await applyMaster(page)
    expect((await offlineState(page)).lureVariants).toEqual(saved.lureVariants)
    await context.close(); context = await launch(true); page = context.pages()[0]!
    await page.goto(url)
    await page.getByRole('button', { name: 'ビジュアルカラー辞書', exact: true }).click()
    const dictionary = page.getByRole('dialog', { name: 'ビジュアルカラー辞書' })
    await dictionary.getByLabel('辞書検索').fill('Lesley')
    await expect(dictionary.locator('[data-variant-id]')).toHaveCount(8)
    await expect(dictionary.getByRole('link')).toHaveCount(8)
    await expect(dictionary.getByRole('img', { name: '汎用ルアーアイコン' })).toHaveCount(8)
    await expect(dictionary.locator('img')).toHaveCount(0)
    await dictionary.screenshot({ path: `docs/rc53/screenshots/${info.project.name}-catalog.png` })
  } finally { await context.close() }
})
