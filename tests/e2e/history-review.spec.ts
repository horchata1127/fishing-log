import { test,expect } from './fixtures'
import { prepareHistory,verifyHistoryTotals,verifyReviews } from '../historyUiHelpers'
import { readFile } from 'node:fs/promises'

test('history previews, idempotent import, style filters, frozen viewpoints, safe export and annotation persist',async({page})=>{
  await prepareHistory(page);await verifyReviews(page)
  await page.getByLabel('レビューへの追記').fill('Synthetic correction, preserve original')
  await page.getByRole('button',{name:'追記を保存',exact:true}).click()
  await expect(page.getByText('Synthetic correction, preserve original',{exact:false}).last()).toBeVisible()
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'JSONで保存',exact:true}).click();const saved=await download
  const data=JSON.parse(await readFile((await saved.path())!,'utf8'));expect(data.reviews[0].snapshot.total).toBe(21);expect(data.reviews[0].annotations).toHaveLength(1)
  await page.getByRole('button',{name:'← ホーム',exact:true}).click()
  await page.locator('[data-trip-id="1"]').click()
  await page.getByRole('region',{name:'釣果履歴',exact:true}).getByRole('button',{name:'編集',exact:true}).first().click()
  const modal=page.getByRole('dialog',{name:'釣果を編集',exact:true})
  await modal.getByRole('button',{name:'キャッチ',exact:true}).click()
  await modal.getByRole('button',{name:'手入力する'}).click();await modal.getByLabel('ルアー名',{exact:true}).fill('Synthetic corrected lure');await modal.getByRole('button',{name:'保存する',exact:true}).click();await expect(modal).not.toBeVisible()
  await page.getByRole('button',{name:'← ホーム',exact:true}).click();await page.getByRole('button',{name:'釣行分析・大反省会',exact:true}).click()
  await expect(page.getByTestId('annual-totals')).toContainText('22匹')
  await verifyReviews(page);await expect(page.getByText('Frozen value',{exact:true})).toBeVisible()
  await page.reload();await page.getByRole('button',{name:'釣行分析・大反省会',exact:true}).click();await verifyReviews(page)
  await page.getByRole('button',{name:'釣行一覧',exact:true}).click();await expect(page.locator('[data-history-key="summary:synthetic:zero"]')).toContainText('0匹 / 集計記録：詳細不明')
})

test('invalid import has no preview and leaves existing annual totals intact',async({page})=>{
  await prepareHistory(page);await page.getByRole('button',{name:'旧釣行・レビュー取込',exact:true}).click()
  await page.getByTestId('history-import').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"format":"areavision-historical-review-import","version":999}')})
  await expect(page.getByRole('alert')).toContainText('format/version');await expect(page.getByRole('region',{name:'取り込みプレビュー'})).toHaveCount(0)
  await verifyHistoryTotals(page)
})
