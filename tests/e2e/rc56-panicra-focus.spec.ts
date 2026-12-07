import { test, expect, restoreViaUI, readAllState } from './fixtures'
import { rc56Fixture } from '../rc56Fixture'
import { checkMaster, applyMaster, masterHome } from '../masterUiHelpers'
import { rc56PanicraFocusCatalog } from '../../src/data/rc56PanicraFocusCatalog'
import { panicraFocusExternalReferences } from '../../src/data/panicraFocusExternalReferences'

test('RC56 shows all FOCUS pairs/links/SVG, preserves legacy IDs and selects ownership and catches', async ({ page }, info) => {
  test.setTimeout(150000)
  await restoreViaUI(page, rc56Fixture())
  const before = await readAllState(page)
  await checkMaster(page); await applyMaster(page)
  const saved = await readAllState(page)
  for (const table of ['lureManufacturers', 'lureSeries', 'lureModels', 'lureVariants', 'lureVisualProfiles']) for (const row of before[table]!) expect(saved[table]).toContainEqual(row)
  for (const table of ['catches', 'myLures', 'trips']) expect(saved[table]).toEqual(before[table])
  for (const name of ['Lesley 50HF', 'くるん タイプ2', 'NOA-W 2.4g']) expect(saved.lureModels!.some(m => m.name === name)).toBe(true)
  await checkMaster(page); await applyMaster(page)
  expect((await readAllState(page)).lureVariants).toEqual(saved.lureVariants)
  await masterHome(page)
  await page.getByRole('button', { name: 'ビジュアルカラー辞書', exact: true }).click()
  const dictionary = page.getByRole('dialog', { name: 'ビジュアルカラー辞書' })
  for (const name of ['VIBESオリーブ', '霞オリーブ']) {
    await dictionary.getByLabel('辞書検索').fill(name)
    await expect(dictionary.locator('[data-variant-id]')).toHaveCount(10)
    for (const t of rc56PanicraFocusCatalog) {
      const model = saved.lureModels!.find(m => m.name === t.model)!, variant = saved.lureVariants!.find(v => v.modelId === model.id && v.colorName === name)!
      const row = dictionary.locator(`[data-variant-id="${variant.id}"]`), ref = panicraFocusExternalReferences.find(r => r.modelName === t.model && r.colorName === name)!
      await expect(row.getByRole('link')).toHaveAttribute('href', ref.product!.url)
      await expect(row.getByRole('img', { name: '汎用ルアーアイコン' })).toBeVisible()
      await expect(row.locator('img')).toHaveCount(0)
    }
  }
  await dictionary.locator('[data-variant-id]').first().screenshot({ path: `docs/rc56/screenshots/${info.project.name}-catalog.png` })
  await dictionary.getByRole('button', { name: '辞書を閉じる', exact: true }).click()
  await page.getByRole('button', { name: /マイルアー/ }).click()
  const target = rc56PanicraFocusCatalog[0]!, model = saved.lureModels!.find(m => m.name === target.model)!, color = saved.lureVariants!.find(v => v.modelId === model.id && v.colorName === 'VIBESオリーブ')!
  for (let i = 0; i < 2; i++) {
    for (const [group,label] of [['メーカー','TIMON'],['シリーズ',target.series],['モデル',target.model],['カラー','VIBESオリーブ']]) await page.getByRole('group', { name: `${group}の候補`, exact: true }).getByRole('button', { name: label, exact: true }).click()
    await page.getByRole('button', { name: '＋ マイルアーに登録', exact: true }).click()
  }
  expect((await readAllState(page)).myLures!.filter(l => l.variantId === color.id)).toHaveLength(1)
  await page.getByRole('button', { name: /戻る/ }).click()
  await page.locator('.trip-row[data-trip-id="1"]').click()
  await page.getByRole('button', { name: '🎣 釣れた！', exact: true }).click()
  const modal = page.getByRole('dialog', { name: '釣果を登録', exact: true })
  await modal.getByRole('button', { name: 'ルアーを選ぶ' }).click()
  const picker = page.getByRole('dialog', { name: 'ルアーを選択', exact: true })
  for (const t of rc56PanicraFocusCatalog) for (const c of t.colors) {
    await picker.getByRole('button', { name: 'カタログ', exact: true }).click()
    await picker.getByLabel('モデルを選んでからカラーを選択').selectOption(String(saved.lureModels!.find(m => m.name === t.model)!.id))
    await picker.locator('.picker-lure-button:has(.picker-lure-main)').filter({ hasText: c.name }).click()
    await expect(modal).toContainText(c.name)
    await modal.getByRole('button', { name: '変更', exact: true }).click()
  }
  await picker.getByRole('button', { name: 'カタログ', exact: true }).click()
  await picker.getByLabel('モデルを選んでからカラーを選択').selectOption(String(model.id))
  await picker.locator('.picker-lure-button:has(.picker-lure-main)').filter({ hasText: 'VIBESオリーブ' }).click()
  await modal.getByRole('button', { name: '保存する', exact: true }).click()
  await expect(modal).not.toBeVisible()
  expect((await readAllState(page)).catches!.at(-1)).toMatchObject({ lureVariantId: color.id, lureName: target.model, lureColor: 'VIBESオリーブ' })
})
