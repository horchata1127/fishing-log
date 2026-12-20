import { test,expect,chromium } from '@playwright/test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepareHistory,openHistory,verifyHistoryTotals,verifyReviews } from '../historyUiHelpers'

test('history analysis, frozen reviews and exports survive a cached offline browser restart',async({},info)=>{
  const origin='http://127.0.0.1:4188',url=origin+'/fishing-log/'
  await fetch(origin+'/__test/version?v=A',{method:'POST'})
  const profile=await mkdtemp(join(tmpdir(),'fish-history-offline-')),mobile=info.project.name.includes('mobile')
  const launch=(offline=false)=>chromium.launchPersistentContext(profile,{offline,serviceWorkers:'allow',viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile})
  let context=await launch()
  try{
    let page=context.pages()[0]!
    await page.goto(url)
    await expect(page.getByText('準備を完了するにはホームで再読み込みしてください。',{exact:true})).toBeVisible()
    await page.getByRole('button',{name:/(?:準備を完了して|更新して)再読み込み/}).click()
    await expect(page.getByText('圏外利用の準備完了',{exact:true})).toBeVisible()
    await prepareHistory(page)
    await page.getByRole('button',{name:'← ホーム',exact:true}).click();await context.close()
    context=await launch(true);page=context.pages()[0]!
    await page.goto(url);await openHistory(page);await verifyHistoryTotals(page);await verifyReviews(page)
    await page.getByLabel('レビューへの追記').fill('Offline annotation');await page.getByRole('button',{name:'追記を保存',exact:true}).click()
    const download=page.waitForEvent('download');await page.getByRole('button',{name:'HTMLで保存',exact:true}).click();expect((await download).suggestedFilename()).toBe('synthetic-independent.html')
    await page.reload();await openHistory(page);await verifyReviews(page);await expect(page.getByText('Offline annotation',{exact:false})).toBeVisible()
  }finally{await context.close()}
})
