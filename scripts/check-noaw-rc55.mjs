// Read-only retailer verification. Images are decoded but never saved or embedded.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { localTypeScript } from './load-local-typescript.mjs'

const loader = await localTypeScript(), browser = await chromium.launch()
try {
  const { noawColors, noawSourceUrl } = await loader.load('src/data/rc55NoawCatalog.ts')
  const page = await browser.newPage(), sources = []
  const sourcesToCheck = [
    ['BackLash', noawSourceUrl],
    ['ウインズ', 'https://store.shopping.yahoo.co.jp/windsweb2/rodeo-noaw24.html'],
    ['Fish Hook', 'https://www.fish-hook.net/products/%E3%83%AD%E3%83%87%E3%82%AA%E3%82%AF%E3%83%A9%E3%83%95%E3%83%88-noa-w%E3%83%8E%E3%82%A2-%E3%83%80%E3%83%96%E3%83%AB-2-4g'],
  ]
  for (const [name, url] of sourcesToCheck) {
    const response = await page.goto(url), text = await page.locator('body').innerText()
    assert.equal(response.status(), 200); assert.ok(text.includes('2.4g'))
    if (name !== 'Fish Hook') for (const c of noawColors) assert.ok([c.name, ...c.aliases].some(n => text.includes(n)), `${name}/${c.code}`)
    if (name !== 'BackLash') assert.ok(text.includes('24.5mm'))
    sources.push({ name, url, status: response.status(), normalColorsConfirmed: name !== 'Fish Hook' ? 6 : undefined, weightG: 2.4, lengthMm: name !== 'BackLash' ? 24.5 : undefined })
  }
  const colors = []
  for (const c of noawColors) {
    const response = await page.goto(c.url), title = await page.title(), text = await page.locator('body').innerText()
    assert.equal(response.status(), 200); assert.match(title, /NOA.?W/i); assert.ok(title.includes('2.4g'))
    assert.ok([c.name, ...c.aliases].some(n => title.includes(n)), title)
    let janVerified = text.includes(c.jan)
    if (new URL(c.url).hostname === 'tackleallstar.com') {
      const product = await (await fetch(`${c.url}.js`)).json()
      janVerified = product.variants.some(v => v.barcode === c.jan && v.sku === c.jan)
    }
    assert.ok(janVerified, `${c.code}: JAN not corroborated`)
    let imageUrl = await page.evaluate(() => document.querySelector('meta[property="og:image"]')?.getAttribute('content') ?? null)
    if (!imageUrl) {
      const pid = new URL(c.url).searchParams.get('pid')
      imageUrl = await page.locator('img').evaluateAll((a, pid) => a.find(i => pid && i.src.includes(`/product/${pid}.`))?.src ?? null, pid)
    }
    if (imageUrl?.startsWith('//')) imageUrl = `https:${imageUrl}`
    const image = imageUrl ? await page.evaluate(async url => {
      const img = new Image(); img.src = url
      try { await img.decode(); return { url, decoded: true, width: img.naturalWidth, height: img.naturalHeight } }
      catch { return { url, decoded: false } }
    }, imageUrl) : undefined
    colors.push({ code: c.code, name: c.name, aliases: c.aliases, jan: c.jan, url: c.url, sourceName: c.sourceName,
      status: response.status(), title, image, embeddedImage: false, appearanceRegistered: false,
      note: 'No ordinary NOA appearance, shared color ID or photograph is inherited. Image permission unconfirmed.' })
  }
  const policies = []
  for (const url of ['https://www.fishing-shop-jh.com/?mode=sk', 'https://tackleallstar.com/policies/terms-of-service']) {
    const response = await page.goto(url)
    policies.push({ url, status: response.status(), imageEmbeddingPermission: 'unconfirmed' })
  }
  await writeFile('docs/rc55/SOURCE_REVIEW.json', JSON.stringify({ checkedAt: new Date().toISOString(), sources, colors, policies,
    casting: { result: 'Known JAN product URLs returned HTTP 202 challenge/empty title. Not adopted.' },
    limitedColorResearch: { result: 'No retailer-confirmed NOA-W-specific limited/shop-original colors found within this review; existence is not ruled out. Ordinary NOA limited colors were excluded.',
      queries: ['ロデオクラフト NOA-W 限定', 'ロデオクラフト ノアダブル オリカラ', 'ロデオクラフト ノアW オリジナルカラー', 'NOA-W 1091'],
      retailerPages: ['https://www.fishing-shop-jh.com/?gid=2904886&mode=grp&sort=n', 'https://www.kitiya.jp/?gid=2590128&mode=grp', 'https://hama.shop-pro.jp/?cbid=2849827&csid=0&mode=cate&page=3&sort=n', 'https://www.backlash.co.jp/sp/item_list/0261913/?kop=1&lm=100&md=1&od=1'] },
  }, null, 2) + '\n')
  console.log(JSON.stringify({ colors: colors.length, individualLinks: colors.length, decodedImages: colors.filter(c => c.image?.decoded).length, embeddedImages: 0 }))
} finally { await browser.close(); await loader.close() }
