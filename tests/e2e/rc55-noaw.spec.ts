import { test, expect, restoreViaUI, readAllState } from './fixtures'
import { rc54Fixture } from '../rc54Fixture'
import { checkMaster, applyMaster, masterHome } from '../masterUiHelpers'
import { noawColors } from '../../src/data/rc55NoawCatalog'

test('RC55 selects all six NOA-W colors, keeps ordinary NOA separate and saves ownership/catch', async ({ page }, info) => {
  test.setTimeout(120000)
  await restoreViaUI(page, rc54Fixture())
  const before = await readAllState(page)
  await checkMaster(page); await applyMaster(page)
  const saved = await readAllState(page), model = saved.lureModels!.find(m => m.name === 'NOA-W 2.4g')!
  expect(model).toMatchObject({ category: 'スプーン', weightG: 2.4, lengthMm: 24.5 })
  expect(saved.lureSeries!.find(s => s.id === model.seriesId)!.name).toBe('NOA-W')
  const colors = saved.lureVariants!.filter(v => v.modelId === model.id)
  expect(colors).toHaveLength(6)
  expect(saved.lureModels!.some(m => m.name === 'Lesley 50HF')).toBe(true)
  expect(saved.lureModels!.some(m => m.name === 'くるん タイプ2')).toBe(true)
  for (const table of ['trips', 'catches', 'myLures']) expect(saved[table]).toEqual(before[table])
  for (const profile of before.lureVisualProfiles!) expect(saved.lureVisualProfiles).toContainEqual(profile)
  expect(saved.lureVisualProfiles!.filter(p => colors.some(v => v.id === p.variantId))).toHaveLength(0)
  await checkMaster(page); await applyMaster(page)
  expect((await readAllState(page)).lureVariants).toEqual(saved.lureVariants)
  await masterHome(page)
  await page.getByRole('button', { name: 'ビジュアルカラー辞書', exact: true }).click()
  const dictionary = page.getByRole('dialog', { name: 'ビジュアルカラー辞書' })
  await dictionary.getByLabel('辞書検索').fill('NOA-W')
  await expect(dictionary.locator('[data-variant-id]')).toHaveCount(6)
  for (const c of noawColors) {
    const v = colors.find(v => v.catalogEvidence.colorCode === c.code)!, row = dictionary.locator(`[data-variant-id="${v.id}"]`)
    await expect(row.getByRole('link')).toHaveAttribute('href', c.url)
    await expect(row.getByRole('img', { name: '汎用ルアーアイコン' })).toBeVisible()
    await expect(row.getByRole('img', { name: '配色プレビュー', exact: true })).toHaveCount(0)
    await expect(row.locator('img')).toHaveCount(0)
  }
  await dictionary.locator(`[data-variant-id="${colors[2]!.id}"]`).screenshot({ path: `docs/rc55/screenshots/${info.project.name}-catalog.png` })
  await dictionary.getByRole('button', { name: '辞書を閉じる', exact: true }).click()
  await page.getByRole('button', { name: /マイルアー/ }).click()
  const choose = async () => {
    for (const [group, label] of [['メーカー', 'RODIO CRAFT'], ['シリーズ', 'NOA-W'], ['モデル', 'NOA-W 2.4g'], ['カラー', '#80 N.03']]) {
      await page.getByRole('group', { name: `${group}の候補`, exact: true }).getByRole('button', { name: label, exact: true }).click()
    }
    await page.getByRole('button', { name: '＋ マイルアーに登録', exact: true }).click()
  }
  await choose(); await choose()
  const no3 = colors.find(v => v.catalogEvidence.colorCode === '80')!
  expect((await readAllState(page)).myLures!.filter(l => l.variantId === no3.id)).toHaveLength(1)
  await page.getByRole('button', { name: /戻る/ }).click()
  await page.locator('.trip-row[data-trip-id="1"]').click()
  await page.getByRole('button', { name: '🎣 釣れた！', exact: true }).click()
  const modal = page.getByRole('dialog', { name: '釣果を登録', exact: true })
  await modal.getByRole('button', { name: 'ルアーを選ぶ' }).click()
  const picker = page.getByRole('dialog', { name: 'ルアーを選択', exact: true })
  const selectModel = async () => {
    await picker.getByRole('button', { name: 'カタログ', exact: true }).click()
    await picker.getByLabel('モデルを選んでからカラーを選択').selectOption(String(model.id))
    await expect(picker.locator('.picker-lure-button:has(.picker-lure-main)')).toHaveCount(6)
  }
  await selectModel()
  for (const c of noawColors) {
    const label = `#${c.code} ${c.name}`
    await picker.locator('.picker-lure-button:has(.picker-lure-main)').filter({ hasText: label }).click()
    await expect(modal).toContainText(label)
    await modal.getByRole('button', { name: '変更', exact: true }).click(); await selectModel()
  }
  await picker.locator('.noa-photo-card').filter({ hasText: '#80 N.03' }).screenshot({ path: `docs/rc55/screenshots/${info.project.name}-catch-selection.png` })
  await picker.getByRole('button', { name: /#80 N.03/ }).click()
  await modal.getByRole('button', { name: '保存する', exact: true }).click()
  await expect(modal).not.toBeVisible()
  expect((await readAllState(page)).catches!.at(-1)).toMatchObject({ lureVariantId: no3.id, lureName: 'NOA-W 2.4g', lureColor: '#80 N.03' })
})

test('RC55 reuses alias IDs and color links without canonicalizing stored user records', async ({ page }, info) => {
  const f = rc54Fixture(), maker = f.data.lureManufacturers.find((m: { id: number; name: string }) => m.name === 'RODIO CRAFT')!
  f.data.lureSeries.push({ id: 900002, manufacturerId: maker.id!, name: 'NOA W' })
  f.data.lureModels.push({ id: 900003, seriesId: 900002, name: 'ノア ダブル 2.4g', category: 'スプーン', weightG: 2.4, lengthMm: 24.5 })
  f.data.lureVariants.push(...noawColors.map((c, i) => ({ id: 910000 + i, modelId: 900003, colorName: c.code === '80' ? '#80 No.3' : `#${c.code} ${c.name}` })))
  await restoreViaUI(page, f)
  const before = await readAllState(page)
  await checkMaster(page); await applyMaster(page)
  const after = await readAllState(page)
  expect(after.lureModels!.filter(m => m.seriesId === 900002)).toEqual(before.lureModels!.filter(m => m.seriesId === 900002))
  expect(after.lureVariants!.filter(v => v.modelId === 900003)).toEqual(before.lureVariants!.filter(v => v.modelId === 900003))
  expect(after.lureModels!.filter(m => m.name === 'NOA-W 2.4g')).toHaveLength(0)
  await masterHome(page)
  await page.getByRole('button', { name: 'ビジュアルカラー辞書', exact: true }).click()
  const dictionary = page.getByRole('dialog', { name: 'ビジュアルカラー辞書' })
  await dictionary.getByLabel('辞書検索').fill('ノア ダブル')
  await expect(dictionary.locator('[data-variant-id]')).toHaveCount(6)
  for (const [i, c] of noawColors.entries()) {
    const row = dictionary.locator(`[data-variant-id="${910000 + i}"]`)
    await expect(row.getByRole('link')).toHaveAttribute('href', c.url)
    await expect(row.getByRole('img', { name: '汎用ルアーアイコン' })).toBeVisible()
  }
  await dictionary.locator('[data-variant-id="910002"]').screenshot({ path: `docs/rc55/screenshots/${info.project.name}-alias-preserved.png` })
})
