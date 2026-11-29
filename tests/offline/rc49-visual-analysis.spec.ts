import { test, expect, chromium } from '@playwright/test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rc49Fixture } from '../rc49Fixture'
import { expectAnalysisPng, expectTrip19Analysis } from '../rc49UiHelpers'

test('RC49 charts and first summary PNG work after a full offline browser restart', async ({}, info) => {
  const origin = 'http://127.0.0.1:4188', url = `${origin}/fishing-log/`
  await fetch(`${origin}/__test/version?v=A`, { method: 'POST' })
  const profile = await mkdtemp(join(tmpdir(), 'fishing-rc49-offline-')), mobile = info.project.name.includes('mobile')
  const launch = (offline = false) => chromium.launchPersistentContext(profile, { offline, serviceWorkers: 'allow', viewport: mobile ? { width: 375, height: 844 } : { width: 1280, height: 800 }, isMobile: mobile, hasTouch: mobile })
  let context = await launch()
  try {
    let page = context.pages()[0]!
    await page.goto(url)
    await page.getByRole('button', { name: /(?:準備を完了して|更新して)再読み込み/ }).click()
    await expect(page.getByText('圏外利用の準備完了', { exact: true })).toBeVisible()
    const messages: string[] = []
    page.on('dialog', async dialog => { messages.push(dialog.message()); await dialog.accept() })
    await page.getByTestId('restore-backup').setInputFiles({ name: 'synthetic-rc49.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rc49Fixture())) })
    await expect.poll(() => messages.length).toBe(2)
    expect(messages[1]).toContain('バックアップから復元したで！')
    await expect(page.getByRole('main')).not.toHaveAttribute('inert')
    await context.close(); context = await launch(true); page = context.pages()[0]!
    const externalRequests: string[] = []
    page.on('request', request => { if (!request.url().startsWith(origin) && !request.url().startsWith('blob:') && !request.url().startsWith('data:')) externalRequests.push(request.url()) })
    await page.goto(url)
    await page.locator('[data-trip-id="19"]').click()
    const analysis = await expectTrip19Analysis(page)
    const panel = page.getByRole('region', { name: '釣行サマリー', exact: true })
    await panel.getByText('サマリー画像・共有', { exact: true }).click()
    await panel.getByRole('button', { name: '画像プレビューを作成', exact: true }).click()
    await expect(panel.getByRole('img', { name: '釣行レポートPNGのプレビュー' })).toBeVisible()
    const [download] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'サマリー画像を保存', exact: true }).click()])
    await download.saveAs(info.outputPath('rc49-offline-summary.png'))
    await expectAnalysisPng(page, panel.getByRole('img', { name: '釣行レポートPNGのプレビュー' }))
    await analysis.getByRole('radio', { name: 'バラシのみ', exact: true }).check()
    await expect(analysis.locator('.depth-bands [data-bucket="上層"] .analysis-fish')).toHaveCount(6)
    await page.getByRole('region', { name: '釣果履歴', exact: true }).locator('.catch-row').filter({ has: page.locator('strong').filter({ hasText: /^キャッチ/ }) }).first().getByRole('button', { name: '編集', exact: true }).click()
    const editing = page.getByRole('dialog', { name: '釣果を編集', exact: true })
    await editing.getByRole('button', { name: 'バラシ', exact: true }).click()
    await editing.getByRole('button', { name: '手前', exact: true }).click()
    await editing.getByRole('button', { name: '保存する', exact: true }).click()
    await expect(editing).not.toBeVisible()
    await expect(analysis.locator('.ratio-totals')).toContainText('60%')
    await expect(analysis.locator('.distance-bands [data-bucket="near"]')).toHaveAttribute('aria-label', '手前：バラシ 1件')
    await page.reload()
    await page.locator('[data-trip-id="19"]').click()
    await expect(page.getByRole('region', { name: '釣果ビジュアル分析', exact: true }).locator('.ratio-totals')).toContainText('60%')
    expect(externalRequests).toEqual([])
  } finally { await context.close() }
})
