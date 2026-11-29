import { test, expect, chromium } from '@playwright/test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { restoreTripList, verifyTripList, verifyTripCountMutations } from '../tripListFixture'

test('cached trip list counts and mutations survive an offline browser restart', async ({}, info) => {
  const origin = 'http://127.0.0.1:4188', url = `${origin}/fishing-log/`
  await fetch(`${origin}/__test/version?v=A`, { method: 'POST' })
  const profile = await mkdtemp(join(tmpdir(), 'fishing-trip-list-offline-'))
  const mobile = info.project.name.includes('mobile')
  const launch = (offline = false) => chromium.launchPersistentContext(profile, { offline, serviceWorkers: 'allow', viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: mobile, hasTouch: mobile })
  let context = await launch()
  try {
    let page = context.pages()[0]!
    await page.goto(url)
    await expect(page.getByText('準備を完了するにはホームで再読み込みしてください。', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: /(?:準備を完了して|更新して)再読み込み/ }).click()
    await expect(page.getByText('圏外利用の準備完了', { exact: true })).toBeVisible()
    await restoreTripList(page)
    await context.close()
    context = await launch(true)
    page = context.pages()[0]!
    await page.goto(url)
    await verifyTripList(page)
    await verifyTripCountMutations(page)
    await page.reload()
    await verifyTripList(page)
  } finally { await context.close() }
})
