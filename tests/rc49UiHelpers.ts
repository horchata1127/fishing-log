import { expect, type Locator, type Page } from '@playwright/test'

export async function expectTrip19Analysis(page: Page) {
  const analysis = page.getByRole('region', { name: '釣果ビジュアル分析', exact: true })
  await expect(analysis.locator('.ratio-totals')).toContainText('13匹')
  await expect(analysis.locator('.ratio-totals')).toContainText('7件')
  await expect(analysis.locator('.ratio-totals')).toContainText('65%')
  await expect(analysis.locator('.depth-bands [data-bucket="上層"]')).toHaveAttribute('aria-label', '上層：キャッチ 11匹／バラシ 6件')
  await expect(analysis.locator('.depth-bands [data-bucket="上層"] .analysis-fish')).toHaveCount(17)
  await expect(analysis.locator('.unassigned-bands [data-bucket="unset"]').first()).toHaveAttribute('aria-label', '未設定：キャッチ 0匹／バラシ 1件')
  await expect(analysis.locator('.distance-bands [data-bucket="offshore"]')).toHaveAttribute('aria-label', '沖：バラシ 7件')
  return analysis
}

/** Inspect actual PNG pixels at the transformed DOM coordinates, not just its file header. */
export async function expectAnalysisPng(page: Page, preview: Locator, lostOnly = false) {
  await expect(preview).toBeVisible()
  const samples = await page.locator('[data-report-card]').evaluate((card, lostOnly) => {
    const origin = card.getBoundingClientRect()
    const targets = [
      { selector: '.depth-bands [data-bucket="上層"] .band-background', x: 0.98, y: 0.8, color: [167, 212, 228] },
      { selector: '.depth-bands [data-bucket="上層"] .analysis-fish ellipse', x: lostOnly ? 0.8 : 0.5, y: lostOnly ? 0.6 : 0.5, color: lostOnly ? [168, 91, 34] : [34, 120, 93] },
      lostOnly ? { selector: '.depth-bands [data-bucket="下層"] .band-background', x: 0.98, y: 0.8, color: [80, 135, 168] }
        : { selector: '.depth-bands [data-bucket="下層"] .analysis-fish ellipse', x: 0.5, y: 0.5, color: [169, 239, 209] },
      { selector: '.distance-bands [data-bucket="offshore"] .band-background', x: 0.98, y: 0.8, color: [145, 190, 208] },
      { selector: '.distance-bands [data-bucket="offshore"] .analysis-fish ellipse', x: 0.8, y: 0.6, color: [168, 91, 34] },
      { selector: '.fishing-bank circle', x: 0.5, y: 0.5, color: [64, 75, 84] },
    ]
    return targets.map(target => {
      const rect = card.querySelector(target.selector)!.getBoundingClientRect()
      return { ...target, px: rect.left - origin.left + rect.width * target.x, py: rect.top - origin.top + rect.height * target.y }
    })
  }, lostOnly)
  const results = await preview.evaluate(async (element, samples) => {
    const image = element as HTMLImageElement
    await image.decode()
    const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight
    const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 0, 0)
    return { width: canvas.width, height: canvas.height, colors: samples.map(sample => ({ selector: sample.selector, actual: [...ctx.getImageData(Math.round(sample.px), Math.round(sample.py), 1, 1).data].slice(0, 3), expected: sample.color })) }
  }, samples)
  expect(results.width).toBe(1080); expect(results.height).toBe(1350)
  for (const sample of results.colors) {
    expect(Math.max(...sample.actual.map((channel, index) => Math.abs(channel - sample.expected[index]!))), JSON.stringify(sample)).toBeLessThanOrEqual(20)
  }
}
