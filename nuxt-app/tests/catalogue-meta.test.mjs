import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { categoryDescription, categoryDisplayName, productDisplayName } from '../utils/storefrontI18n.js'
import { privatePageMeta, productPageMeta, isNoIndexPath, seoDescription, socialImageMeta } from '../utils/storefrontSeo.js'

test('catalogue translations keep merchant wording, units and phase', () => {
  const product = { Product_Name: 'AC Motor 3Ph, 120.6Hp' }
  assert.equal(productDisplayName(product, 'ar'), 'محرك تيار متردد ثلاثي الطور 120.6 حصان')
  assert.equal(productDisplayName({ name: 'AC Motor 1Ph 0.5HP' }, 'ar'), 'محرك تيار متردد أحادي الطور 0.5 حصان')
  assert.match(productDisplayName({ name: 'AC Motor 3P 25Hp' }, 'ar'), /ثلاثي/)
  assert.equal(productDisplayName({ ...product, Product_Name_Ar: 'اسم معتمد' }, 'ar'), 'اسم معتمد')
  assert.equal(productDisplayName(product, 'en'), product.Product_Name)
  assert.equal(productDisplayName({ name: 'Other Motor' }, 'ar'), 'Other Motor')
  assert.equal(categoryDisplayName({ name: 'Fan Cover', name_ar: '.' }, 'ar'), 'غطاء المروحة')
  assert.equal(categoryDisplayName({ name: 'Fan Cover' }), 'Fan Cover')
})

test('dot-only descriptions are replaced and translations are preserved', () => {
  for (const text of ['.', ' - ', '', ' ... ', null]) {
    assert.equal(categoryDescription({ description: text }), '')
    assert.equal(seoDescription(text, 'Useful description'), 'Useful description')
  }
  assert.equal(seoDescription('غطاء المحرك'), 'غطاء المحرك')
})

test('product variants have distinct titles and descriptions, including Arabic', () => {
  const motor = sku => productPageMeta({ Product_Sku: sku }, 'Motor', '230V')
  assert.equal(motor('001').title, 'Motor – 001 | ISC')
  assert.notEqual(motor('001').description, motor('002').description)
  assert.match(productPageMeta({ Product_Code: 'P1' }, 'محرك', 'Motor', 'ar').description, /تسوّق محرك – P1/)
  assert.match(productPageMeta({ id: 52 }, 'Motor', '.').title, /52/)
})

test('private titles and descriptions differ by route and remain non-indexable', () => {
  const paths = ['/login','/cart','/cart/checkout','/account','/register','/forgot-password','/reset-password','/already-verified','/verified-success','/verify-error']
  for (const lang of ['en', 'ar']) {
    const titles = paths.map(path => {
      assert.ok(isNoIndexPath(path))
      const meta = privatePageMeta(path + '?token=secret', lang)
      assert.ok(meta.description && !meta.description.includes('secret'))
      return meta.title
    })
    assert.equal(new Set(titles).size, paths.length)
  }
  assert.equal(privatePageMeta('/ar'), null)
})

test('store cards match locale, use absolute paths, and never override real product photos', () => {
  const site = 'https://example.org'
  for (const lang of ['en', 'ar']) {
    const meta = socialImageMeta(site, lang)
    assert.equal(meta[0].content, site + '/share-' + lang + '.jpg?v=isc')
    assert.equal(meta.find(m => m.name === 'twitter:image').content, meta[0].content)
    assert.equal(meta.find(m => m.property === 'og:image:width').content, '1200')
  }
  const item = socialImageMeta(site, 'ar', site + '/motor.jpg', 'محرك')
  assert.equal(item[0].content, site + '/motor.jpg')
  assert.ok(!item.some(m => m.property === 'og:image:width'))
})

test('app and touch icons have the declared dimensions', () => {
  const read = path => readFileSync(new URL('../public/' + path, import.meta.url))
  const manifest = JSON.parse(read('site.webmanifest'))
  assert.equal(manifest.name, 'Industrial Supplies Center LLC')
  assert.equal(manifest.short_name, 'ISC')
  for (const {src, sizes} of [...manifest.icons, {src:'/apple-touch-icon.png',sizes:'180x180'}, {src:'/favicon-32.png',sizes:'32x32'}]) {
    const png = read(src.slice(1))
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), sizes)
  }
  assert.equal(read('favicon.ico').readUInt16LE(4), 3)
})
