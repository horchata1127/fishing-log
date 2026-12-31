import { expect, type Page } from '@playwright/test'

export function tripListScenario() {
  const data: Record<string, any[]> = Object.fromEntries(['trips', 'catches', 'tripEvents', 'lureManufacturers', 'lureSeries', 'lureModels', 'lureVariants', 'myLures', 'rods', 'reels', 'lines', 'tackleSets'].map(name => [name, []]))
  const names = ['キャッチのみ', '混在釣行', 'バラシのみ', '釣果なし', '長い釣り場名'.repeat(15)]
  data.trips = names.map((name, index) => ({ id: index + 1, fishingAreaName: name, fishingDate: '2026-11-28', startedAt: '2026-11-28T00:00:00.000Z', fishingStyle: 'AREA_TROUT' }))
  let id = 1
  for (const [tripId, results] of [[1, ['catch', 'catch']], [2, ['catch', 'lost', undefined]], [3, ['lost']], [5, Array(13).fill(undefined)]] as const) {
    for (const resultType of results) data.catches!.push({ id: id++, tripId, caughtAt: '2026-11-28T01:00:00.000Z', lureName: 'テストルアー', lureColor: '赤', ...(resultType ? { resultType } : {}), ...(resultType === 'lost' ? { lostDistance: 'near' } : {}) })
  }
  return { format: 'fishing-log-backup', version: 4, exportedAt: '2026-11-28T02:00:00.000Z', data }
}

export async function restoreTripList(page: Page) {
  const messages: string[] = []
  const accept = async (dialog: import('@playwright/test').Dialog) => { messages.push(dialog.message()); await dialog.accept() }
  page.on('dialog', accept)
  try {
    await page.getByTestId('restore-backup').setInputFiles({ name: 'synthetic-trip-list.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tripListScenario())) })
    await expect.poll(() => messages.length).toBe(2)
    expect(messages[1]).toContain('バックアップから復元したで！')
    await expect(page.getByRole('main')).not.toHaveAttribute('inert')
  } finally { page.off('dialog', accept) }
}

export async function verifyTripList(page: Page) {
  await page.getByRole('combobox', { name: '年度' }).selectOption('2026')
  for (const [id, count] of [[1, 2], [2, 2], [3, 0], [4, 0], [5, 13]]) {
    const row = page.locator(`[data-trip-id="${id}"]`)
    await expect(row.locator('.trip-catch-count')).toHaveText(`${count}匹`)
    await expect(row).toContainText('2026/11/28')
    await expect(row).toContainText('エリアトラウト')
    const [info, badge, bounds] = await Promise.all([row.locator('.trip-info').boundingBox(), row.locator('.trip-catch-count').boundingBox(), row.boundingBox()])
    expect(info!.x + info!.width).toBeLessThanOrEqual(badge!.x)
    expect(badge!.x + badge!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  // Check that legacy records match detail aggregation and the existing row still opens it.
  await page.locator('[data-trip-id="2"]').click()
  await expect(page.getByText('キャッチ 2匹／バラシ 1回', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '← ホーム', exact: true }).click()
}

export async function verifyTripCountMutations(page: Page) {
  const row = page.locator('[data-trip-id="4"]')
  const home = async (count: number) => {
    await page.getByRole('button', { name: '← ホーム', exact: true }).click()
    await expect(row.locator('.trip-catch-count')).toHaveText(`${count}匹`)
    await row.click()
  }
  await row.click()
  await page.getByRole('button', { name: '🎣 釣れた！', exact: true }).click()
  const modal = page.getByRole('dialog', { name: '釣果を登録', exact: true })
  await modal.getByRole('button', { name: '手入力する' }).click()
  await modal.getByLabel('ルアー名', { exact: true }).fill('テストルアー')
  await modal.getByRole('button', { name: '保存する', exact: true }).click()
  await expect(modal).not.toBeVisible()
  await home(1)
  const history = page.getByRole('region', { name: '釣果履歴', exact: true })
  const editing = page.getByRole('dialog', { name: '釣果を編集', exact: true })
  await history.getByRole('button', { name: '編集', exact: true }).click()
  await editing.getByRole('button', { name: 'バラシ', exact: true }).click()
  await editing.getByRole('button', { name: '手前', exact: true }).click()
  await editing.getByRole('button', { name: '保存する', exact: true }).click()
  await expect(editing).not.toBeVisible()
  await home(0)
  await history.getByRole('button', { name: '編集', exact: true }).click()
  await editing.getByRole('button', { name: 'キャッチ', exact: true }).click()
  await editing.getByRole('button', { name: '保存する', exact: true }).click()
  await expect(editing).not.toBeVisible()
  await home(1)
  const accepted = page.waitForEvent('dialog').then(dialog => dialog.accept())
  await history.getByRole('button', { name: '削除', exact: true }).click()
  await accepted
  await expect(history.getByRole('button', { name: '削除', exact: true })).toHaveCount(0)
  await home(0)
  await page.getByRole('button', { name: '← ホーム', exact: true }).click()
}
