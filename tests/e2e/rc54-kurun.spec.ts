import { test, expect, restoreViaUI, readAllState } from './fixtures'
import { rc54Fixture } from '../rc54Fixture'
import { checkMaster, applyMaster, masterHome } from '../masterUiHelpers'
import { rc54KurunCatalog, kurunOfficialUrl } from '../../src/data/rc54KurunCatalog'

test('RC54 distinguishes both Kurun types, displays every appearance/link and registers ownership/catch', async ({ page }, info) => {
  test.setTimeout(120000)
  await restoreViaUI(page, rc54Fixture())
  const before = await readAllState(page)
  await checkMaster(page); await applyMaster(page)
  const saved = await readAllState(page), type1 = saved.lureModels!.find(m => m.name === 'くるん タイプ1')!, type2 = saved.lureModels!.find(m => m.name === 'くるん タイプ2')!
  expect(type1.id).toBe(8003); expect(type1.weightG).toBe(1.1)
  expect(type2).toMatchObject({ seriesId: type1.seriesId, lengthMm: 45, weightG: 1.5, category: 'その他' })
  expect(saved.lureVariants!.filter(v => v.modelId === type2.id)).toHaveLength(13)
  expect(saved.lureModels!.some(m => m.name === 'Lesley 50HF')).toBe(true)
  for (const table of ['trips', 'catches', 'myLures']) expect(saved[table]).toEqual(before[table])
  for (const row of before.lureVisualProfiles!) expect(saved.lureVisualProfiles).toContainEqual(row)
  await checkMaster(page); await applyMaster(page)
  const repeated = await readAllState(page)
  expect(repeated.lureVariants).toEqual(saved.lureVariants); expect(repeated.lureVisualProfiles).toEqual(saved.lureVisualProfiles)
  await masterHome(page)
  await page.getByRole('button', { name: 'ビジュアルカラー辞書', exact: true }).click()
  const dictionary = page.getByRole('dialog', { name: 'ビジュアルカラー辞書' })
  for (const model of [type1, type2]) {
    await dictionary.getByLabel('辞書検索').fill(model.name)
    await expect(dictionary.locator('[data-variant-id]')).toHaveCount(13)
  }
  const colors = saved.lureVariants!.filter(v => v.modelId === type2.id)
  for (const color of rc54KurunCatalog[0]!.colors) {
    const variant = colors.find(v => v.colorName === color.label)!, row = dictionary.locator(`[data-variant-id="${variant.id}"]`)
    await expect(row.getByRole('link').first()).toHaveAttribute('href', color.sourceUrl)
    await expect(row.getByRole('img', { name: '配色プレビュー', exact: true })).toBeVisible()
    await expect(row.locator('img')).toHaveCount(0)
  }
  const firstRow = dictionary.locator(`[data-variant-id="${colors[0]!.id}"]`)
  await firstRow.screenshot({ path: `docs/rc54/screenshots/${info.project.name}-type2-color.png` })
  await dictionary.getByLabel('辞書検索').fill('くるん タイプ1')
  await expect(dictionary.locator('[data-variant-id="8100"]').getByRole('link').first()).toHaveAttribute('href', kurunOfficialUrl)
  await dictionary.locator('[data-variant-id="8100"]').screenshot({ path: `docs/rc54/screenshots/${info.project.name}-type1-preserved.png` })
  await dictionary.getByRole('button', { name: '辞書を閉じる', exact: true }).click()
  await page.getByRole('button', { name: /マイルアー/ }).click()
  const choose = async () => {
    for (const [group, label] of [['メーカー', 'SMITH'], ['シリーズ', 'くるん'], ['モデル', 'くるん タイプ2'], ['カラー', '03 FLレッドピンク']]) {
      await page.getByRole('group', { name: `${group}の候補`, exact: true }).getByRole('button', { name: label, exact: true }).click()
    }
    await page.getByRole('button', { name: '＋ マイルアーに登録', exact: true }).click()
  }
  await choose(); await choose()
  const red = colors.find(v => v.colorName === '03 FLレッドピンク')!
  expect((await readAllState(page)).myLures!.filter(l => l.variantId === red.id)).toHaveLength(1)
  await page.getByRole('button', { name: /戻る/ }).click()
  await page.locator('.trip-row[data-trip-id="1"]').click()
  await page.getByRole('button', { name: '🎣 釣れた！', exact: true }).click()
  const modal = page.getByRole('dialog', { name: '釣果を登録', exact: true })
  await modal.getByRole('button', { name: 'ルアーを選ぶ' }).click()
  const picker = page.getByRole('dialog', { name: 'ルアーを選択', exact: true })
  await picker.getByRole('button', { name: 'カタログ', exact: true }).click()
  for (const model of [type1, type2]) {
    await picker.getByLabel('モデルを選んでからカラーを選択').selectOption(String(model.id))
    await expect(picker.locator('.picker-lure-button:has(.picker-lure-main)')).toHaveCount(13)
  }
  for (const color of rc54KurunCatalog[0]!.colors) {
    await picker.locator('.picker-lure-button:has(.picker-lure-main)').filter({ hasText: color.label }).click()
    await expect(picker).not.toBeVisible()
    await expect(modal).toContainText(color.label)
    await modal.getByRole('button', { name: '変更', exact: true }).click()
    await picker.getByRole('button', { name: 'カタログ', exact: true }).click()
    await picker.getByLabel('モデルを選んでからカラーを選択').selectOption(String(type2.id))
  }
  await picker.locator('.noa-photo-card').filter({ hasText: '03 FLレッドピンク' }).screenshot({ path: `docs/rc54/screenshots/${info.project.name}-catch-selection.png` })
  await picker.getByRole('button', { name: /03 FLレッドピンク/ }).click()
  await modal.getByRole('button', { name: '保存する', exact: true }).click()
  await expect(modal).not.toBeVisible()
  expect((await readAllState(page)).catches!.at(-1)).toMatchObject({ lureVariantId: red.id, lureName: 'くるん タイプ2', lureColor: '03 FLレッドピンク' })
})
