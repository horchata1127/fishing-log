// Read-only storefront checks. No product images are written to the repository.
import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { localTypeScript } from './load-local-typescript.mjs'
const product = 'https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf'
const response = await fetch(`${product}.js`)
if (!response.ok) throw new Error(`Product JSON: ${response.status}`)
const data = await response.json()
if (data.variants.length !== 8) throw new Error('Re-review changed color count')
const loader = await localTypeScript()
try {
  const { lesleyColors, rc53LesleyCatalog } = await loader.load('src/data/rc53LesleyCatalog.ts')
  assert.deepEqual(data.variants.map(v => [String(v.id), v.title]), lesleyColors.map(c => [c.variant, `#${c.code} ${c.name}`]))
  const t = rc53LesleyCatalog[0]
  assert.ok(data.description.includes(`Size：${t.length}mm`))
  assert.ok(data.description.includes(`Weight：${t.weight}g`))
  assert.ok(data.description.includes('Type：ハイフロート'))
} finally { await loader.close() }
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const variants = []
  for (const v of data.variants) {
    const url = `${product}?variant=${v.id}`
    const r = await fetch(url)
    const html = await r.text()
    variants.push({ label: v.title, variant: String(v.id), url, status: r.status, titlePresent: html.includes(v.title), variantPresent: html.includes(String(v.id)) })
  }
  const images = []
  for (const value of data.images) {
    const url = value.startsWith('//') ? `https:${value}` : value
    const result = await page.evaluate(async url => {
      const img = new Image(); img.src = url
      try { await img.decode(); return { decoded: true, width: img.naturalWidth, height: img.naturalHeight } }
      catch { return { decoded: false, width: 0, height: 0 } }
    }, url)
    images.push({ url, ...result, registered: false, reason: 'External display permission not confirmed; use existing SVG fallback.' })
  }
  const termsUrl = 'https://t-route.net/policies/terms-of-service'
  const terms = await fetch(termsUrl)
  const termsText = await terms.text()
  const jhUrl = 'https://www.fishing-shop-jh.com/?gid=3232599&mode=grp&sort=n'
  const jhResponse = await fetch(jhUrl)
  const result = {
    checkedAt: new Date().toISOString(), productTitle: data.title, vendor: data.vendor,
    sourceUrl: product, jsonUrl: `${product}.js`, variants, images,
    terms: { url: termsUrl, status: terms.status, copyrightMention: /著作権|知的財産|Intellectual Property/i.test(termsText), permission: 'unconfirmed' },
    corroboratingSources: ['https://any-netshop.shop-pro.jp/?pid=193493678', 'https://www.area-island.com/?pid=195076501'],
    manufacturerSource: { status: 'unconfirmed', retailerNamesAcceptedByUser: true, note: 'User instructed adopting retailer names because Rodio Craft has no official website. Retailer chart was inspected; manufacturer authorship is unverified.' },
    jh: { url: jhUrl, status: jhResponse.status, note: 'Category is linked from Lesley parent; no verified individual product URL obtained.' },
    casting: { url: 'https://castingnet.jp/shop/detail.php?no=269704&s=46', note: 'Store arrival announcement; no verified individual-color online product URL obtained.' },
  }
  if (variants.some(v => v.status !== 200 || !v.titlePresent || !v.variantPresent)) throw new Error('Product verification failed')
  await writeFile('docs/rc53/SOURCE_REVIEW.json', JSON.stringify(result, null, 2) + '\n')
  console.log(JSON.stringify({ variants: variants.length, decodedImages: images.filter(i => i.decoded).length, registeredImages: 0, termsStatus: terms.status }))
} finally { await browser.close() }
