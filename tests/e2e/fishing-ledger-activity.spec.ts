import { catalogFixture, expect, restoreViaUI, test } from './fixtures'

function fixture() {
  const base = catalogFixture()
  const savedAt = '2027-03-01T00:00:00.000Z'
  const legacy = { fishingStyle: 'OTHER', source: 'synthetic-import', recordGranularity: 'summary' }
  return {
    ...base, version: 14,
    data: {
      ...base.data,
      fishSpecies: [], facilities: [], zones: [], appMetadata: [], areaMaps: [],
      tripWeatherLocations: [], tripWeatherHours: [], tripWeatherRequests: [],
      lureVisualProfiles: [], temporaryLureColors: [], lureMasterImportHistory: [],
      archivedReviews: [], historyImportBatches: [], budgetSettings: [],
      trips: [
        { id: 1, fishingDate: '2027-01-31', fishingAreaName: '合成池', fishingStyle: 'AREA_TROUT', startedAt: '2027-01-30T23:00:00.000Z', endedAt: '2027-01-31T03:00:00.000Z' },
        { id: 2, fishingDate: '2026-12-31', fishingAreaName: '合成川上流', fishingStyle: 'OTHER', startedAt: '2026-12-31T00:00:00.000Z' },
        { id: 3, fishingDate: '2027-02-01', fishingAreaName: '合成湖', fishingStyle: 'OTHER', startedAt: '2027-02-01T00:00:00.000Z', endedAt: '2027-02-01T03:00:00.000Z' },
      ],
      catches: [
        { id: 1, tripId: 1, caughtAt: '2027-01-31T01:00:00.000Z', lureName: '合成ルアー' },
        { id: 2, tripId: 1, caughtAt: '2027-01-31T02:00:00.000Z', resultType: 'lost', lostDistance: 'near' },
      ],
      historicalTrips: [
        { externalId: '1', entryKind: 'manual', source: 'manual', fishingDate: '2027-01-31', recordGranularity: 'summary', fishingAreaName: '合成池の別釣行', catchCount: 3 },
        { ...legacy, externalId: 'old', fishingDate: '2026-12-31', fishingAreaName: '前年の合成釣り場', catchCount: 7 },
        { ...legacy, externalId: 'february', fishingDate: '2027-02-01', fishingAreaName: '合成川下流', catchCount: 2 },
        { ...legacy, externalId: 'confirmed-free', fishingDate: '2025-01-01', fishingAreaName: '合成無料釣行', catchCount: 0 },
      ],
      tripExpenses: [
        { tripKind: 'detail', tripId: 1, permitYen: 1200, updatedAt: savedAt },
        { tripKind: 'summary', tripId: '1', transport: 'none', updatedAt: savedAt, confirmedAt: savedAt },
        { tripKind: 'summary', tripId: 'confirmed-free', transport: 'none', updatedAt: savedAt, confirmedAt: savedAt },
      ],
      gearPurchaseEvents: [
        { id: 'a', purchaseDate: '2027-01-31', amountYen: 500, memo: '合成購入 A' },
        { id: 'b', purchaseDate: '2027-01-31', amountYen: 500, memo: '合成購入 B' },
      ],
    },
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-01T00:00:00Z'))
  await restoreViaUI(page, fixture())
})

test('one home timeline combines ledger rows and keeps spend and catches aligned across year and month boundaries', async ({ page }, info) => {
  const annual = page.getByRole('region', { name: '年間実績' })
  const year = annual.getByLabel('年度')
  const timeline = page.getByRole('region', { name: '活動タイムライン' })
  const spending = annual.getByTestId('ledger-annual-spending')
  await expect(year).toHaveValue('2027')
  await expect(annual.getByTestId('ledger-annual-catches')).toHaveText('6匹')
  await expect(spending).toHaveText('2,200円')
  await expect(annual).toContainText('釣行 4回')
  await expect(annual).toContainText('費用未確認 3件')
  await expect(annual).toContainText('部分集計')
  await expect(timeline.locator('[data-activity-key]')).toHaveCount(6)
  expect(await timeline.locator('[data-activity-key]').evaluateAll(rows => rows.map(row => row.getAttribute('data-activity-key')))).toEqual([
    'detail:3', 'summary:february', 'detail:1', 'gear:a', 'gear:b', 'summary:1',
  ])
  await expect(timeline.locator('[data-activity-key="detail:3"]')).toContainText('費用 未登録')
  await expect(timeline.locator('[data-activity-key="detail:1"]')).toContainText('1,200円（入力途中）')
  await expect(timeline.locator('[data-activity-key="summary:1"]')).toContainText('0円（確認済み）')
  await expect(timeline.getByRole('article').filter({ hasText: '500円' })).toHaveCount(2)
  await expect(timeline).toContainText('合成購入 A')
  await expect(timeline).toContainText('合成購入 B')
  const width = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await page.screenshot({ path: info.outputPath('ledger-home.png'), scale: 'css' })
  await timeline.screenshot({ path: info.outputPath('ledger-timeline.png'), scale: 'css' })

  await page.getByText('月間実績', { exact: true }).click()
  const months = page.getByRole('table', { name: '月間実績' })
  await expect(months.getByRole('rowheader')).toHaveCount(12)
  const january = months.getByRole('row').filter({ has: page.getByRole('rowheader', { name: '1月', exact: true }) })
  await expect(january.getByRole('cell')).toHaveText(['2回', '4匹', '1,200円', '1,000円', /2,200円.*部分集計/])
  const february = months.getByRole('row').filter({ has: page.getByRole('rowheader', { name: '2月', exact: true }) })
  await expect(february.getByRole('cell')).toHaveText(['2回', '2匹', '—', '—', /未集計.*部分集計/])
  const march = months.getByRole('row').filter({ has: page.getByRole('rowheader', { name: '3月', exact: true }) })
  await expect(march.getByRole('cell')).toHaveText(['0回', '0匹', '—', '—', '0円'])
  if (info.project.name.includes('mobile')) {
    const viewport = page.viewportSize()!
    await page.setViewportSize({ width: 320, height: viewport.height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.setViewportSize(viewport)
  }
  await page.getByText('月間実績', { exact: true }).evaluate(summary => summary.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: info.outputPath('ledger-months.png'), scale: 'css' })

  await timeline.locator('[data-activity-key="summary:february"]').getByRole('button', { name: '旧釣行を開く' }).click()
  await expect(page.locator('[data-history-key]')).toHaveCount(1)
  await expect(page.locator('[data-history-key="summary:february"]')).toContainText('合成川下流')
  await page.getByRole('button', { name: '← ホーム' }).click()
  await page.getByRole('region', { name: '進行中の釣行' }).getByRole('button', { name: /合成川上流/ }).click()
  await expect(page.getByRole('button', { name: '🎣 釣れた！', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '← ホーム' }).click()

  await year.selectOption('2026')
  await expect(annual.getByTestId('ledger-annual-catches')).toHaveText('7匹')
  await expect(spending).toHaveText('未集計')
  await expect(timeline.getByRole('article')).toHaveCount(2)
  await expect(timeline).toContainText('前年の合成釣り場')
  await expect(timeline).not.toContainText('合成購入')
  await year.selectOption('2025')
  await expect(spending).toHaveText('0円')
  await expect(annual).not.toContainText('部分集計')
  await expect(timeline).toContainText('費用 0円（確認済み）')
  await page.getByText('月間実績', { exact: true }).click()
  await expect(january.getByRole('cell')).toHaveText(['1回', '0匹', '0円', '—', '0円'])
  await year.selectOption('2028')
  await expect(annual).toContainText('釣行 0回')
  await expect(spending).toHaveText('0円')
  await expect(timeline).toContainText('この年度の活動記録はありません。')
  await year.selectOption('2027')
  await expect(spending).toHaveText('2,200円')
})

test('expense, purchase, summary and date edits update the home totals when their existing forms are used', async ({ page }) => {
  const annual = page.getByRole('region', { name: '年間実績' })
  const year = annual.getByLabel('年度')
  const spending = annual.getByTestId('ledger-annual-spending')
  const catches = annual.getByTestId('ledger-annual-catches')
  const save = page.getByRole('button', { name: '保存する', exact: true })
  const back = page.getByRole('button', { name: '← 戻る', exact: true })
  const detail = page.locator('[data-activity-key="detail:1"]')
  const manual = page.locator('[data-activity-key="summary:1"]')
  await year.selectOption('2027')

  await detail.getByRole('button', { name: '釣行費用' }).click()
  const expense = page.getByRole('dialog', { name: '釣行費用' })
  await expense.getByLabel('釣券代').fill('1500')
  await expense.getByRole('button', { name: '費用を保存' }).click()
  await expect(expense).toContainText('釣行費用を保存しました。')
  await expense.getByRole('button', { name: '閉じる' }).click()
  await expect(spending).toHaveText('2,500円')

  await page.getByRole('button', { name: '釣具購入', exact: true }).click()
  await page.getByRole('button', { name: '釣具購入を登録' }).click()
  await page.getByLabel('購入日').fill('2027-02-02')
  await page.getByLabel('金額（税込・円）').fill('600')
  await save.click()
  await expect(page.getByText('釣具購入を保存しました。')).toBeVisible()
  await back.click()
  await expect(spending).toHaveText('3,100円')

  await page.locator('[data-activity-key="gear:a"]').getByRole('button', { name: '購入を編集' }).click()
  await expect(page.getByLabel('メモ（任意）')).toHaveValue('合成購入 A')
  await page.getByLabel('金額（税込・円）').fill('700')
  await save.click()
  await expect(page.getByText('釣具購入を保存しました。')).toBeVisible()
  const second = page.getByRole('article').filter({ hasText: '合成購入 B' })
  page.once('dialog', dialog => dialog.accept())
  await second.getByRole('button', { name: '購入を削除' }).click()
  await expect(second).toHaveCount(0)
  await back.click()
  await expect(spending).toHaveText('2,800円')

  await manual.getByRole('button', { name: '集計釣行を編集' }).click()
  await expect(page.getByLabel('総釣果数（匹）')).toHaveValue('3')
  await page.getByLabel('総釣果数（匹）').fill('4')
  await save.click()
  await expect(page.getByText('集計釣行を保存しました。')).toBeVisible()
  await back.click()
  await expect(catches).toHaveText('7匹')
  await manual.getByRole('button', { name: '集計釣行を編集' }).click()
  await expect(page.getByLabel('総釣果数（匹）')).toHaveValue('4')
  await back.click()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('article').filter({ hasText: '合成池の別釣行' }).getByRole('button', { name: '集計釣行を削除' }).click()
  await expect(page.getByText('記録を削除しました。')).toBeVisible()
  await back.click()
  await expect(catches).toHaveText('3匹')

  await detail.getByRole('button', { name: /^合成池 / }).click()
  await page.getByRole('button', { name: '釣行情報を編集' }).click()
  const editor = page.getByRole('dialog', { name: '釣行情報を編集' })
  await editor.getByLabel('釣行日').fill('2026-12-31')
  await editor.getByRole('button', { name: '変更内容を確認' }).click()
  await editor.getByRole('button', { name: '保存する' }).click()
  await expect(editor).toHaveCount(0)
  await page.getByRole('button', { name: '← ホーム' }).click()
  await expect(catches).toHaveText('2匹')
  await expect(spending).toHaveText('1,300円')
  await expect(detail).toHaveCount(0)
  await year.selectOption('2026')
  await expect(catches).toHaveText('8匹')
  await expect(spending).toHaveText('1,500円')
  await expect(detail).toContainText('2026/12/31')
  await page.getByText('月間実績', { exact: true }).click()
  const december = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: '12月', exact: true }) })
  await expect(december.getByRole('cell')).toHaveText(['3回', '8匹', '1,500円', '—', /1,500円.*部分集計/])
})
