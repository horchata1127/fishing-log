import { chromium, expect, test } from '@playwright/test'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { offlineReady, origin, url } from './masterCatalogRegression'

test('ledger forms defer a waiting update and retain offline records across a profile restart', async ({}, info) => {
  await fetch(`${origin}/__test/version?v=A`, { method: 'POST' })
  const profile = await mkdtemp(join(tmpdir(), 'synthetic-ledger-records-'))
  const mobile = info.project.name.includes('mobile')
  const launch = (offline = false) => chromium.launchPersistentContext(profile, {
    offline, serviceWorkers: 'allow', locale: 'ja-JP', timezoneId: 'Asia/Tokyo',
    isMobile: mobile, hasTouch: mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
  })
  let context = await launch()
  try {
    let page = context.pages()[0]!
    await page.goto(url)
    await offlineReady(page)
    await page.getByRole('button', { name: '釣具購入', exact: true }).click()
    await page.getByRole('button', { name: '釣具購入を登録', exact: true }).click()
    await page.getByLabel('金額（税込・円）').fill('450')
    await fetch(`${origin}/__test/version?v=B`, { method: 'POST' })
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update() })
    await expect(page.getByRole('button', { name: '更新して再読み込み', exact: true })).toBeDisabled()
    await expect(page.getByLabel('金額（税込・円）')).toHaveValue('450')
    await context.setOffline(true)
    await page.getByRole('button', { name: '保存する', exact: true }).click()
    await expect(page.getByRole('region', { name: '購入履歴' })).toContainText('450円')
    await page.getByRole('button', { name: '← 戻る', exact: true }).click()
    await page.getByRole('button', { name: '実施済みの釣行を登録' }).click()
    await page.getByRole('button', { name: '集計形式で登録' }).click()
    await page.getByLabel('総釣果数（匹）').fill('0')
    await page.getByLabel('釣り場名（任意）').fill('オフライン合成釣行')
    await page.getByRole('button', { name: '保存する', exact: true }).click()
    await page.getByRole('button', { name: '保存した釣行の費用を入力' }).click()
    const expense = page.getByRole('dialog', { name: '釣行費用' })
    await expect(page.getByRole('button', { name: '更新して再読み込み', exact: true })).toBeDisabled()
    await expense.getByLabel('交通区分').selectOption('none')
    await expense.getByRole('checkbox').check()
    await expense.getByRole('button', { name: '費用を保存' }).click()
    await expect(expense).toContainText('確認済み')
    await context.close()

    context = await launch(true)
    page = context.pages()[0]!
    await page.goto(url)
    await page.getByRole('button', { name: '釣具購入', exact: true }).click()
    const purchases = page.getByRole('region', { name: '購入履歴' })
    await expect(purchases).toContainText('450円')
    await purchases.getByRole('button', { name: '編集' }).click()
    await page.getByLabel('金額（税込・円）').fill('550')
    await page.getByRole('button', { name: '保存する', exact: true }).click()
    await expect(purchases).toContainText('550円')
    page.once('dialog', dialog => dialog.accept())
    await purchases.getByRole('button', { name: '購入を削除' }).click()
    await expect(purchases.getByRole('article')).toHaveCount(0)
    await page.getByRole('button', { name: '← 戻る', exact: true }).click()
    await page.getByRole('button', { name: '実施済みの釣行を登録' }).click()
    const summaries = page.getByRole('region', { name: '集計釣行', exact: true })
    await expect(summaries).toContainText('0匹')
    await summaries.getByRole('button', { name: '編集', exact: true }).click()
    await page.getByLabel('総釣果数（匹）').fill('1')
    await page.getByRole('button', { name: '保存する', exact: true }).click()
    await expect(summaries).toContainText('1匹')
    await page.getByRole('button', { name: '詳細形式で登録' }).click()
    await page.getByLabel('釣行日', { exact: true }).fill('2026-10-10')
    await page.getByLabel('開始日時（日本時間）').fill('2026-10-10T09:00')
    await page.getByLabel('終了日時（日本時間）').fill('2026-10-10T11:00')
    await page.getByLabel('釣り場', { exact: true }).fill('圏外の詳細釣行')
    await page.getByRole('button', { name: '詳細釣行を保存', exact: true }).click()
    await page.getByRole('button', { name: '釣果を事後登録' }).click()
    const capture = page.getByRole('dialog', { name: '釣果を登録', exact: true })
    await capture.getByLabel('釣果日時（日本時間）').fill('2026-10-10T10:30')
    await capture.getByRole('button', { name: '手入力する' }).click()
    await capture.getByLabel('ルアー名', { exact: true }).fill('合成ルアー')
    await capture.getByRole('button', { name: '保存する', exact: true }).click()
    await expect(capture).not.toBeVisible()
    await page.getByRole('button', { name: '← ホーム', exact: true }).click()
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: '📦 データをバックアップ', exact: true }).click(),
    ])
    const path = info.outputPath('synthetic-offline-ledger.json')
    await download.saveAs(path)
    const backup = JSON.parse(await readFile(path, 'utf8'))
    expect(backup.version).toBe(14)
    expect(backup.data.gearPurchaseEvents).toEqual([])
    expect(backup.data.historicalTrips).toEqual([expect.objectContaining({ catchCount: 1, fishingAreaName: 'オフライン合成釣行' })])
    expect(backup.data.tripExpenses).toEqual([expect.objectContaining({ tripKind: 'summary', confirmedAt: expect.any(String) })])
    expect(backup.data.catches).toEqual([expect.objectContaining({ caughtAt: '2026-10-10T01:30:00.000Z' })])
  } finally {
    await context.close()
  }
})
