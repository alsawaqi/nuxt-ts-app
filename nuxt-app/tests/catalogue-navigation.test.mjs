import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { setImmediate } from 'node:timers/promises'
import ts from 'typescript'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import { categoryDisplayName, localizedField } from '../utils/storefrontI18n.js'

test('category labels fall back to the real name for a dot placeholder', () => {
  const row = { Product_Sub_Sub_Department_Name: 'Air Compressor Accessories', Product_Sub_Sub_Department_Name_Ar: ' . ' }
  assert.equal(categoryDisplayName(row, 'ar'), 'Air Compressor Accessories')
  assert.equal(categoryDisplayName(row, 'en'), 'Air Compressor Accessories')
  assert.equal(categoryDisplayName({ ...row, Product_Sub_Sub_Department_Name_Ar: 'ملحقات' }, 'ar'), 'ملحقات')
  assert.equal(categoryDisplayName({ name: '.' }, 'ar'), '')
})

async function catalogue(brands = [], language = 'en') {
  const file = new URL('../pages/index.vue', import.meta.url)
  const { descriptor } = parse(readFileSync(file, 'utf8'), { filename: file.pathname })
  const { content } = compileScript(descriptor, { id: 'directory-test' })
  const { outputText } = ts.transpileModule(content, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const route = vue.reactive({ query: {} })
  const requests = []
  const exports = {}
  const data = {
    '/api/productdepartment': [{ id: 1, name: 'Motors' }, { id: 2, name: 'Electrical' }],
    '/api/productbrand': brands,
    '/api/categories/1/subcategories': [{ id: '3', name: 'Induction' }, { id: 4, name: 'Other' }],
    '/api/subcategories/3/subsubcategories': [{ id: 5, name: 'Three phase', Slug: 'three-phase' }],
  }
  runInNewContext(outputText, {
    exports,
    require: name => name === 'vue'
      ? { ...vue, onMounted() {}, withAsyncContext: fn => [fn(), () => {}] }
      : {},
    definePageMeta() {},
    useRoute: () => route,
    useRouter: () => ({}),
    useHead() {},
    useRuntimeConfig: () => ({ public: {} }),
    useStorefrontLocale: () => ({
      categoryName: row => row?.name, localePath: x => x, t: key => key,
      locale: vue.ref(language), field: (row, fields) => localizedField(row, fields, language),
    }),
    useNuxtApp: () => ({
      $axios: { async get(url) { requests.push(url); return { data: data[url] } } },
    }),
    useAsyncData: async (_, fetcher) => ({ data: vue.ref(await fetcher()) }),
  })
  const page = await exports.default.setup({}, { expose() {} })
  async function follow(location) {
    route.query = Object.fromEntries(Object.entries(location.query)
      .filter(([, value]) => value != null).map(([key, value]) => [key, String(value)]))
    await setImmediate()
  }
  return { page, follow, requests }
}

test('all views share a filter scoped to each category level without downloading other branches', async () => {
  const { page, follow, requests } = await catalogue()
  page.nameFilter.value = ' MOTor '
  assert.equal(page.categoryItems.value.length, 1)
  assert.equal(page.slices.value.length, 1)
  await follow(page.itemLocation(page.categoryItems.value[0]))
  assert.equal(page.nameFilter.value, '')
  assert.equal(page.categoryItems.value.length, 2)
  page.nameFilter.value = 'induction'
  await follow(page.itemLocation(page.categoryItems.value[0]))
  assert.equal(page.categoryItems.value.length, 1)
  const leaf = page.itemLocation(page.categoryItems.value[0])
  assert.equal(page.activePieTitle.value, 'Induction')
  assert.equal(leaf.path, '/departments/three-phase')
  assert.deepEqual({ ...leaf.query }, { deptId: 1, subId: 3, subSubId: 5 })
  assert.equal(page.crumbs.value[1].label, 'Motors')
  await follow(page.backLocation.value)
  assert.equal(page.nameFilter.value, 'induction')
  await follow(page.crumbs.value[0].to)
  assert.equal(page.nameFilter.value, ' MOTor ')
  page.nameFilter.value = 'none'
  assert.equal(page.categoryItems.value.length, 0)
  page.clearFilter()
  assert.equal(page.categoryItems.value.length, 2)
  assert.deepEqual(requests, [
    '/api/productdepartment', '/api/productbrand', '/api/categories/1/subcategories',
    '/api/subcategories/3/subsubcategories',
  ])
})

test('brands display the API name with or without a logo and filter independently of categories', async () => {
  const { page, requests } = await catalogue([
    { id: 1, Products_Brands_Name: 'Wika', Brands_Image_Path: null },
    { id: 2, Products_Brands_Name: 'ABB', Brands_Image_Path: 'brands/example.jpg' },
    { id: 3, Brand_Name: 'Legacy' },
  ])
  assert.deepEqual(Array.from(page.matchingBrands.value, brand => brand.label), ['ABB', 'Legacy', 'Wika'])
  page.brandFilter.value = ' WIK '
  assert.equal(page.matchingBrands.value.length, 1)
  assert.equal(page.matchingBrands.value[0].label, 'Wika')
  assert.equal(page.nameFilter.value, '')
  assert.deepEqual(requests, ['/api/productdepartment', '/api/productbrand'])
})

test('Arabic brand names fall back to the original name and either name is searchable', async () => {
  const { page } = await catalogue([
    { id: 1, Products_Brands_Name: 'Air', Products_Brands_Name_Ar: 'هواء' },
    { id: 2, Products_Brands_Name: 'Power', Products_Brands_Name_Ar: '.' },
  ], 'ar')
  page.brandFilter.value = 'air'
  assert.equal(page.matchingBrands.value[0].label, 'هواء')
  page.brandFilter.value = 'هواء'
  assert.equal(page.matchingBrands.value[0].id, 1)
  page.brandFilter.value = 'Power'
  assert.equal(page.matchingBrands.value[0].label, 'Power')
})

test('translated legacy brands remain searchable by both older name fields', async () => {
  const { page } = await catalogue([
    { id: 1, Brand_Name: 'Air', Products_Brands_Name_Ar: 'هواء' },
    { id: 2, name: 'Tools', Products_Brands_Name_Ar: 'أدوات' },
  ], 'ar')
  page.brandFilter.value = 'AIR'
  assert.equal(page.matchingBrands.value[0]?.label, 'هواء')
  page.brandFilter.value = 'tools'
  assert.equal(page.matchingBrands.value[0]?.label, 'أدوات')
})
