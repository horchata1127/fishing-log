import { expect, type Page } from '@playwright/test'
import { historyScenario, independentReviewScenario, historyBackupScenario } from './historyFixture'

export async function restoreHistoryFixture(page:Page){
  const messages:string[]=[]
  const handler=async(dialog:import('@playwright/test').Dialog)=>{messages.push(dialog.message());await dialog.accept()}
  page.on('dialog',handler)
  try{
    await page.getByTestId('restore-backup').setInputFiles({name:'synthetic-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(historyBackupScenario()))})
    await expect.poll(()=>messages.length).toBe(2)
    expect(messages[1]).toContain('バックアップから復元したで！')
  }finally{page.off('dialog',handler)}
}
export async function openHistory(page:Page){await page.getByRole('button',{name:'釣行分析・大反省会',exact:true}).click();await expect(page.getByRole('heading',{name:'釣行分析',exact:true})).toBeVisible()}
export async function importHistoryFixture(page:Page,data:unknown=historyScenario()){
  await page.getByRole('button',{name:'旧釣行・レビュー取込',exact:true}).click()
  await page.getByTestId('history-import').setInputFiles({name:'synthetic-history.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  await expect(page.getByRole('region',{name:'取り込みプレビュー'})).toBeVisible()
  await page.getByLabel('バックアップ・プレビュー・競合を確認しました').check()
  await page.getByRole('button',{name:'確認して取り込む',exact:true}).click()
  await expect(page.getByRole('status').filter({hasText:'取り込み完了'})).toBeVisible()
}
export async function verifyHistoryTotals(page:Page){
  await page.getByRole('button',{name:'年間分析',exact:true}).click()
  const totals=page.getByTestId('annual-totals')
  await expect(totals).toContainText('3釣行');await expect(totals).toContainText('21匹')
  await expect(page.getByText('集計記録 2回・詳細記録 1回。',{exact:false})).toBeVisible()
  await expect(page.getByText('1釣行・2イベント / 捕獲 1匹・バラシ 1回 / イベント回収率 50%',{exact:true})).toBeVisible()
  await page.getByRole('combobox',{name:'釣り種',exact:true}).selectOption('CHUBBING');await expect(totals).toContainText('1釣行');await expect(totals).toContainText('1匹')
  await page.getByRole('combobox',{name:'釣り種',exact:true}).selectOption('AREA_TROUT')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)
}
export async function prepareHistory(page:Page){
  await restoreHistoryFixture(page);await openHistory(page)
  await importHistoryFixture(page);await importHistoryFixture(page)
  await expect(page.getByRole('status').filter({hasText:'旧釣行0件・新規レビュー0件'})).toBeVisible()
  await importHistoryFixture(page,independentReviewScenario());await verifyHistoryTotals(page)
}
export async function verifyReviews(page:Page){
  await page.getByRole('button',{name:'反省会',exact:true}).click()
  const select=page.getByRole('combobox',{name:'レビューを選択',exact:true});await expect(select.locator('option')).toHaveCount(3)
  await select.selectOption('synthetic-original')
  await expect(page.getByText('<img src=x onerror=alert(1)> & <script>alert(1)</script>',{exact:true})).toBeVisible()
  expect(await page.locator('[data-testid="archived-review"] img').count()).toBe(0)
  await select.selectOption('synthetic-independent');await expect(page.getByText('Frozen value',{exact:true})).toBeVisible()
}
