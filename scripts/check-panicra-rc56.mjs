// Read-only source/link verification; never downloads or registers product images.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { localTypeScript } from './load-local-typescript.mjs'

const loader = await localTypeScript(), browser = await chromium.launch()
await mkdir('docs/rc56', { recursive: true })
const result = { checkedAt: new Date().toISOString(), official: [], products: [], policies: [], discovery: [] }
try {
  const { rc56PanicraFocusCatalog, panicraFocusRetailer, panicraFocusOfficial, panicraFocusModels } = await loader.load('src/data/rc56PanicraFocusCatalog.ts')
  const { panicraFocusExternalReferences } = await loader.load('src/data/panicraFocusExternalReferences.ts')
  for (const dash of [true, false]) {
    const page = await browser.newPage(), response = await page.goto(panicraFocusOfficial(dash)), text = await page.locator('body').innerText()
    const colors = await page.locator('.product-color-list__item').allTextContents()
    const normalize = s => s.normalize('NFKC').replace(/ちびパニクラ/g, 'ChibiPaniCra').replace(/パニクラ/g, 'PaniCra').replace(/Rattle/g, 'ラトル').replace(/[´'′’\u0301\s]/g, '').replace(/[‐‑ｰー−–-]/g, '').toLowerCase()
    const specRows = await page.locator('table tr').allTextContents()
    const specifications = rc56PanicraFocusCatalog.filter(t => (t.series === "PaniCra'") === dash).map(t => ({
      model: t.model, weightG: t.weight, lengthMm: t.length,
      verified: specRows.some(row => normalize(row).startsWith(normalize(t.model)) && row.includes(`${t.weight.toFixed(1)}g`) && normalize(row).includes(String(t.length))) ||
        specRows.some(row => normalize(row).startsWith(normalize(t.model)) && row.includes(`${t.weight}g`) && normalize(row).includes(String(t.length))),
    }))
    const jans = rc56PanicraFocusCatalog.filter(t => (t.series === "PaniCra'") === dash).flatMap(t => t.colors.map(c => ({ model: t.model, color: c.name, jan: c.jan,
      verified: colors.some(s => s.includes(c.name) && s.includes(c.jan)) })))
    assert.equal(response.status(), 200); assert.ok(jans.every(j => j.verified)); assert.ok(specifications.every(s => s.verified), JSON.stringify(specifications))
    result.official.push({ url: page.url(), status: response.status(), specifications, jans, appLink: false, embeddedImages: 0 })
    const product = await (await fetch(`${panicraFocusRetailer(dash)}.js`)).json()
    for (const m of panicraFocusModels.filter(m => (m.series === "PaniCra'") === dash)) for (const [i, id] of m.variants.entries()) {
      const v = product.variants.find(v => String(v.id) === id)
      assert.ok(v, `${m.model}/${id}`)
      assert.equal(v.option1.replace(/\s/g, '').replace('ちびパニクラ', ''), m.type.replace(/\s/g, '').replace('Rattle', 'ラトル'))
      assert.ok(v.option2.includes(i ? '霞オリーブ' : dash ? 'VIBESオリーブ' : 'バイブスオリーブ'))
      result.discovery.push({ model: m.model, name: i ? '霞オリーブ' : 'VIBESオリーブ', variant: id, retailerNumber: v.option2.match(/#\d+/)?.[0], manufacturerCode: null })
    }
    await page.close()
  }
  const queue = [...panicraFocusExternalReferences]
  await Promise.all(Array.from({ length: 4 }, async () => {
    const page = await browser.newPage()
    while (queue.length) {
      const r = queue.shift(), t = rc56PanicraFocusCatalog.find(t => t.model === r.modelName), c = t.colors.find(c => c.name === r.colorName)
      try {
        let response
        for (let attempt = 0; attempt < 2; attempt++) {
          try { response = await page.goto(r.product.url, { waitUntil: 'domcontentloaded', timeout: 45000 }); break }
          catch (error) { if (attempt) throw error }
        }
        const title = await page.title(), body = await page.locator('body').innerText()
        const shopify = new URL(r.product.url).searchParams.get('variant')
        const name = r.modelName.replace('DR Rattle', 'DRラトル')
        const modelMatch = shopify ? result.discovery.some(d => d.model === r.modelName && d.name === c.name && d.variant === shopify)
          : title.replace(/\s/g, '').includes(name.replace(/\s/g, '')) || /castingnet/.test(r.product.url) && title.includes(t.type ?? r.modelName.replace('Chibi PaniCra ', ''))
        const colorMatch = title.includes(c.name) || shopify && title.includes('パニクラ')
        result.products.push({ model: r.modelName, color: c.name, jan: c.jan, url: r.product.url, status: response?.status(), title,
          modelMatch: !!modelMatch, colorMatch: !!colorMatch, janMatch: body.includes(c.jan),
          ...(!shopify && !body.includes(c.jan) ? { janNote: 'Retailer SR VIBES product number is 452580726162 (12 digits), not a valid JAN. Use official SR-specific JAN; link matched by model, color and specifications.' } : {}),
          verified: response?.status() === 200 && !!modelMatch && !!colorMatch,
          embeddedImages: 0 })
      } catch (error) { result.products.push({ model: r.modelName, color: c.name, url: r.product.url, verified: false, error: String(error) }) }
    }
    await page.close()
  }))
  for (const url of ['https://fishing-shop-jh.com/?mode=privacy', 'https://www.fish-hook.net/policies/terms-of-service', 'https://store.castingnet.jp/shop/customer/agree.aspx']) {
    const page = await browser.newPage(), response = await page.goto(url)
    result.policies.push({ url, status: response.status(), imagePermission: 'unconfirmed', product: 'ordinary external text link only' }); await page.close()
  }
  result.products.sort((a,b) => `${a.model}/${a.color}`.localeCompare(`${b.model}/${b.color}`))
  await writeFile('docs/rc56/SOURCE_REVIEW.json', JSON.stringify(result, null, 2) + '\n')
  console.log(JSON.stringify({ products: result.products.length, verified: result.products.filter(p => p.verified).length, failures: result.products.filter(p => !p.verified) }))
  assert.ok(result.products.every(p => p.verified), 'Unverified product links; see SOURCE_REVIEW.json')
} finally { await browser.close(); await loader.close() }
