import { chromium, expect, test } from '@playwright/test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { budgetFixture, budgetTestTime, openStartForm } from '../budgetFixture'
import { restoreViaUI } from '../e2e/fixtures'
import { offlineReady, origin, url } from './masterCatalogRegression'

test('offline ledger blocks unconfirmed trips, then requires approval before an offline start', async ({}, info) => {
  await fetch(`${origin}/__test/version?v=A`, { method: 'POST' })
  const profile = await mkdtemp(join(tmpdir(), 'synthetic-ledger-budget-'))
  const mobile = info.project.name.includes('mobile')
  const context = await chromium.launchPersistentContext(profile, {
    serviceWorkers: 'allow', locale: 'ja-JP', timezoneId: 'Asia/Tokyo',
    isMobile: mobile, hasTouch: mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
  })
  try {
    const page = context.pages()[0]!
    await page.clock.setFixedTime(budgetTestTime)
    await page.goto(url)
    await offlineReady(page)
    await restoreViaUI(page, budgetFixture(45_000, true))
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByTestId('ledger-budget-month')).toHaveText('0円')
    await openStartForm(page, '圏外の合成池')
    const start = page.getByRole('button', { name: '🎣 釣行開始', exact: true })
    await start.click()
    const blocked = page.getByRole('region', { name: '新しい釣行を開始できません' })
    await expect(blocked).toContainText('費用未確認の釣行が 2件')
    for (const facility of ['合成湖', '合成川']) {
      await blocked.getByRole('button', { name: `${facility}の釣行費用` }).click()
      const expense = page.getByRole('dialog', { name: '釣行費用' })
      await expense.getByRole('checkbox').check()
      await expense.getByRole('button', { name: '費用を保存' }).click()
      await expect(expense).toContainText('保存済み：確認済み')
      await expense.getByRole('button', { name: '閉じる' }).click()
    }
    await start.click()
    const borrow = page.getByRole('dialog', { name: '前借りして釣行を開始しますか？' })
    await expect(borrow).toContainText('495,000円')
    await borrow.getByRole('button', { name: 'キャンセル' }).click()
    await expect(borrow).toHaveCount(0)
    await start.click()
    await borrow.getByRole('button', { name: '前借りして開始' }).click()
    await expect(page.getByRole('button', { name: '🎣 釣れた！', exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('region', { name: '活動タイムライン' })).toContainText('圏外の合成池')
    await openStartForm(page)
    await start.click()
    await expect(page.getByRole('alert')).toContainText('進行中の釣行があります')
    await expect(page.getByRole('button', { name: '圏外の合成池を再開' })).toBeVisible()
  } finally {
    await context.close()
  }
})
