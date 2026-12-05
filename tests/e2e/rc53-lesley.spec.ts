import { test, expect, restoreViaUI, readAllState } from './fixtures'
import { rc43Fixture } from '../rc43Fixture'
import { checkMaster, applyMaster, masterHome } from '../masterUiHelpers'
import { lesleyColors, lesleyProductUrl } from '../../src/data/rc53LesleyCatalog'

test('RC53 search, exact color links, SVG fallback, ownership and catch selection', async ({ page, context }, info) => {
  test.setTimeout(120000)
  const fixture = { ...rc43Fixture(), version: 12, data: { ...rc43Fixture().data, areaMaps: [] } }
  await restoreViaUI(page, fixture)
  const before = await readAllState(page)
  await checkMaster(page); await applyMaster(page)
  const saved = await readAllState(page)
  expect(saved.catches).toEqual(before.catches); expect(saved.myLures).toEqual(before.myLures)
  const model = saved.lureModels!.find(m => m.name === 'Lesley 50HF')!
  expect(model).toMatchObject({ category: 'ミノー', lengthMm: 50, actionType: 'F', weightG: 1.6 })
  const colors = saved.lureVariants!.filter(v => v.modelId === model.id)
  expect(colors).toHaveLength(8)
  await checkMaster(page); await applyMaster(page)
  expect((await readAllState(page)).lureVariants).toEqual(saved.lureVariants)
  await masterHome(page)
  await page.getByRole('button', { name: 'ビジュアルカラー辞書', exact: true }).click()
  const dictionary = page.getByRole('dialog', { name: 'ビジュアルカラー辞書' })
  await dictionary.getByLabel('辞書検索').fill('RODIO CRAFT')
  await expect(dictionary.locator('[data-variant-id]').first()).toContainText('RODIO CRAFT')
  for (const term of ['Lesley', 'Lesley 50HF', 'トメノ神']) {
    await dictionary.getByLabel('辞書検索').fill(term)
    await expect(dictionary.locator(`[data-variant-id="${colors[1]!.id}"]`)).toBeVisible()
  }
  await dictionary.getByLabel('辞書検索').fill('Lesley')
  for (const c of lesleyColors) {
    const variant = colors.find(v => v.catalogEvidence.colorCode === c.code)!
    const row = dictionary.locator(`[data-variant-id="${variant.id}"]`)
    await expect(row.getByRole('link')).toHaveAttribute('href', `${lesleyProductUrl}?variant=${c.variant}`)
    await expect(row.getByRole('img', { name: '汎用ルアーアイコン' })).toBeVisible()
    await expect(row.locator('img')).toHaveCount(0)
  }
  await dictionary.screenshot({ path: `docs/rc53/screenshots/${info.project.name}-catalog.png` })
  await dictionary.locator(`[data-variant-id="${colors[1]!.id}"]`).screenshot({ path: `docs/rc53/screenshots/${info.project.name}-color-detail.png` })
  await context.setOffline(true)
  await expect(dictionary.locator(`[data-variant-id="${colors[0]!.id}"]`).getByRole('img', { name: '汎用ルアーアイコン' })).toBeVisible()
  await context.setOffline(false)
  await dictionary.getByRole('button', { name: '辞書を閉じる', exact: true }).click()
  await page.getByRole('button', { name: /マイルアー/ }).click()
  const choose = async () => {
    for (const [group, label] of [['メーカー', 'RODIO CRAFT'], ['シリーズ', 'Lesley'], ['モデル', 'Lesley 50HF'], ['カラー', '#02 トメノ神']]) {
      await page.getByRole('group', { name: `${group}の候補`, exact: true }).getByRole('button', { name: label, exact: true }).click()
    }
    await page.getByRole('button', { name: '＋ マイルアーに登録', exact: true }).click()
  }
  await choose(); await choose()
  expect((await readAllState(page)).myLures!.filter(l => l.variantId === colors[1]!.id)).toHaveLength(1)
  await page.getByRole('button', { name: /戻る/ }).click()
  await page.locator('.trip-row[data-trip-id="1"]').click()
  await page.getByRole('region', { name: '釣果履歴', exact: true }).getByRole('button', { name: '編集', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '釣果を編集', exact: true })
  await editor.getByRole('button', { name: '変更', exact: true }).click()
  const picker = page.getByRole('dialog', { name: 'ルアーを選択', exact: true })
  await picker.getByRole('button', { name: 'カタログ', exact: true }).click()
  await picker.getByLabel('モデルを選んでからカラーを選択').selectOption(String(model.id))
  await expect(picker.locator('.picker-lure-button:has(.picker-lure-main)')).toHaveCount(8)
  await picker.screenshot({ path: `docs/rc53/screenshots/${info.project.name}-catch-picker.png` })
  await picker.getByRole('button', { name: /#02 トメノ神/ }).click()
  await editor.getByRole('button', { name: '保存する', exact: true }).click()
  await expect(editor).not.toBeVisible()
  expect((await readAllState(page)).catches![0]).toMatchObject({ lureVariantId: colors[1]!.id, lureName: model.name, lureColor: '#02 トメノ神' })
  await page.getByRole('button', { name: '🎣 釣れた！', exact: true }).click()
  const registration = page.getByRole('dialog', { name: '釣果を登録', exact: true })
  await registration.getByRole('button', { name: 'ルアーを選ぶ' }).click()
  await picker.getByRole('button', { name: 'カタログ', exact: true }).click()
  await picker.getByLabel('モデルを選んでからカラーを選択').selectOption(String(model.id))
  await picker.screenshot({ path: `docs/rc53/screenshots/${info.project.name}-registration-picker.png` })
  await picker.getByRole('button', { name: /#08 コパーブラウン/ }).click()
  await registration.getByRole('button', { name: '保存する', exact: true }).click()
  await expect(registration).not.toBeVisible()
  expect((await readAllState(page)).catches!.at(-1)).toMatchObject({ lureVariantId: colors[7]!.id, lureName: model.name, lureColor: '#08 コパーブラウン' })
})
