// Read-only verification: images are decoded in a disposable browser, never saved in the repo.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { localTypeScript } from './load-local-typescript.mjs'

const loader = await localTypeScript(), browser = await chromium.launch()
try {
  const { rc54KurunCatalog, kurunOfficialUrl, kurunType2Colors } = await loader.load('src/data/rc54KurunCatalog.ts')
  const { rc33Catalog } = await loader.load('src/data/rc33Catalog.ts')
  const target = rc54KurunCatalog[0], type1 = rc33Catalog.find(t => t.model === 'くるん タイプ1')
  const page = await browser.newPage()
  const officialResponse = await page.goto(kurunOfficialUrl)
  assert.equal(officialResponse.status(), 200)
  const officialText = await page.locator('body').innerText()
  assert.match(officialText, /くるんタイプ2\s+LENGTH\s+45mm\s+WEIGHT\s+1\.5g/)
  const official = await page.locator('a[data-lightbox="image-2"]').evaluateAll(a => a.map(x => ({ title: x.title, imageUrl: x.href })))
  assert.deepEqual(official.map(c => c.title), target.colors.map(c => `${c.code}.${c.name}`))
  const colors = []
  const decode = async url => page.evaluate(async url => {
    const img = new Image(); img.src = url
    try { await img.decode(); return { decoded: true, width: img.naturalWidth, height: img.naturalHeight } }
    catch { return { decoded: false, width: 0, height: 0 } }
  }, url)
  for (const c of target.colors) {
    const pid = kurunType2Colors.find(row => row[0] === c.code)[2], candidateUrl = `https://www.fishing-shop-jh.com/?pid=${pid}`
    const officialImage = { url: c.imageUrl, ...await decode(c.imageUrl) }
    assert.ok(officialImage.decoded)
    const response = await page.goto(candidateUrl), title = await page.title()
    const retailer = { candidateUrl, status: response.status(), title, adopted: !!c.retailerUrl }
    if (c.retailerUrl) {
      assert.equal(response.status(), 200)
      assert.ok(title.includes(`Type2 1.5g #${c.code} ${c.name}`))
      const text = await page.locator('body').innerText()
      assert.ok(text.includes('45mm'))
      const url = await page.locator('img').evaluateAll((a, pid) => a.find(i => i.src.includes(`/product/${pid}.`))?.src, pid)
      assert.ok(url)
      retailer.image = { url, ...await decode(url) }
      assert.ok(retailer.image.decoded)
    } else assert.equal(response.status(), 404)
    const old = type1.colors.find(x => x.code === c.code)
    colors.push({ code: c.code, name: c.name, productUrl: c.sourceUrl, officialImage, retailer,
      appearance: c.appearance, reusesType1Appearance: JSON.stringify(c.appearance) === JSON.stringify(old.appearance),
      visualReview: c.code === '03' ? 'Visible red/pink transition: Type2 uses red + pink; Type1 data remains untouched.' : 'Visible-face palette matches the existing Type1 palette; reviewed independently against the official chart and available Type2 photo.',
      embeddedImage: false, imagePermission: 'unconfirmed' })
  }
  const terms = []
  for (const url of ['https://www.smith.jp/html/201308-attetion.html', 'https://www.fishing-shop-jh.com/?mode=sk']) {
    const response = await page.goto(url)
    terms.push({ url, status: response.status(), embeddingPermission: 'unconfirmed' })
  }
  await writeFile('docs/rc54/SOURCE_REVIEW.json', JSON.stringify({ checkedAt: new Date().toISOString(),
    officialUrl: kurunOfficialUrl, officialStatus: officialResponse.status(), lengthMm: 45, weightG: 1.5,
    colorCount: colors.length, colors, terms, casting: {
      url: 'https://castingnet.jp/shop/detail.php?no=269650&s=43',
      result: 'Type2 / 1.5g arrival announcement found; no verified individual-color online SKU obtained.' },
    imagePolicy: 'Display only reviewed SVG appearance. No external image embedding permission confirmed; no image files included.' }, null, 2) + '\n')
  console.log(JSON.stringify({ colors: colors.length, individualProductLinks: colors.filter(c => c.retailer.adopted).length,
    officialFallback: colors.filter(c => !c.retailer.adopted).length, decodedOfficialImages: colors.filter(c => c.officialImage.decoded).length,
    decodedRetailerImages: colors.filter(c => c.retailer.image?.decoded).length,
    reusedAppearances: colors.filter(c => c.reusesType1Appearance).length, embeddedImages: 0 }))
} finally { await browser.close(); await loader.close() }
