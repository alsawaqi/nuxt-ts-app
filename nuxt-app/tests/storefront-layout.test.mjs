import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = async (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('shared layouts keep routed content in a stable flex item before the footer', async () => {
  for (const path of ['layouts/layout.vue', 'layouts/layouts.vue']) {
    const layout = await source(path)

    assert.match(layout, /min-h-screen flex flex-col/)
    assert.match(layout, /<div [^>]*class="flex-1">\s*<slot\s*\/>\s*<\/div>\s*<Footer\s*\/>/)
  }
})

test('the storefront can bypass sticky navigation without replacing the catalogue hash', async () => {
  const layout = await source('layouts/layouts.vue')
  assert.match(layout, /href="#store-content" @click.prevent="skipToContent".*nav\.skip/)
  assert.match(layout, /content\.value\?\.focus\(/)
  assert.match(layout, /id="store-content" ref="content" tabindex="-1"/)
  assert.ok(layout.indexOf('href="#store-content"') < layout.indexOf('<Header'))
})

test('the pie view pairs its dial with the same index and stacks both on mobile', async () => {
  const home = await source('pages/index.vue')
  const dial = await source('components/CategoryDial.vue')
  assert.match(home, /<CategoryDial v-else-if="viewMode === 'pie'"/)
  assert.match(dial, /grid-template-areas: "stage tools" "stage index"/)
  assert.match(dial, /grid-template-areas: "tools" "stage" "index"/)
  assert.match(dial, /role="radiogroup"/)
})

test('storefront grid track lists use Tailwind arbitrary-value spaces', async () => {
  const expectations = new Map([
    ['components/account/AccountAddresses.vue', ['grid-cols-[120px_1fr]']],
    ['components/account/AccountProfile.vue', ['grid-cols-[120px_1fr]']],
    ['components/account/AccountOrders.vue', ['lg:grid-cols-[minmax(0,1fr)_320px]']],
    ['pages/cart/index.vue', ['grid-cols-[64px_1fr_auto]', 'sm:grid-cols-[84px_1fr_auto]', 'grid-cols-[120px_1fr]']],
  ])

  for (const [path, classNames] of expectations) {
    const contents = await source(path)

    for (const className of classNames) {
      assert.ok(contents.includes(className), `${path} must contain ${className}`)
    }
  }
})

test('every shopping page uses the same branded navigation, search and cart', async () => {
  const layout = await source('layouts/layouts.vue')
  const home = await source('pages/index.vue')
  const header = await source('layouts/inc/header.vue')
  assert.match(layout, /<Header\s*\/>/)
  assert.match(home, /layout: 'layouts'/)
  assert.doesNotMatch(home, /<header\b|<SearchAutocomplete/)
  for (const control of ['src="/logonew1.jpg"', '<SearchAutocomplete', 'to="/cart"', '<LanguageSwitcher',
    'aria-controls="store-menu"', ':aria-expanded="mobileMenuOpen"', '@keydown.esc', 'menuButton.value?.focus()']) {
    assert.ok(header.includes(control), control)
  }
})

test('home navigation retains category context and discards stale responses', async () => {
  const home = await source('pages/index.vue')
  const header = await source('layouts/inc/header.vue')
  assert.ok(header.includes('query: { section, deptId, subId }'))
  assert.ok(home.includes('watch([selectedDepartment, selectedSubCategory], loadCategories)'))
  assert.ok(home.includes('if (version !== requestVersion) return'))
  assert.match(home, /if \(version !== requestVersion\) return\s+subCategories.value = children\s+subSubCategories.value = leaves/)
  assert.ok(home.includes(':to="itemLocation(item)"'))
})

test('Tailwind 4 keeps the storefront legacy cursor and border defaults', async () => {
  const css = await source('assets/css/storefront-rtl.css')

  assert.match(css, /border-color:\s*var\(--color-gray-200,\s*#e5e7eb\)/)
  assert.match(css, /button:not\(:disabled\)/)
  assert.match(css, /\[role='link'\]/)
  assert.match(css, /button:disabled/)
})

test('cart quantity writes remain optimistic while checkout waits for confirmation', async () => {
  const cartStore = await source('stores/cart.ts')
  const cartPage = await source('pages/cart/index.vue')

  const optimisticUpdate = cartStore.indexOf('existing.quantity = quantity')
  const queuedWrite = cartStore.indexOf('quantityQueue.enqueue(offerKey(product), quantity, confirmedQuantity)')

  assert.ok(optimisticUpdate >= 0)
  assert.ok(queuedWrite > optimisticUpdate)
  assert.match(cartPage, /cartActionBlocked = computed\(\(\) => cartMutationInFlight\.value \|\| cart\.quantitySyncPending\)/)
  assert.match(cartPage, /cart\.quantitySyncPending \? t\('cart\.updatingCart'\)/)
})

test('cart preserves address preferences during loading and temporary failures', async () => {
  const cart = await source('pages/cart/index.vue')
  const start = cart.indexOf('watch(() => cart.selectedAddressId,')
  const selection = cart.slice(start, cart.indexOf('watch(() => cart.selectedLocationId,', start))
  assert.match(selection, /if \(!isClient \|\| addressListLoading\.value \|\| addressListError\.value\) return/)
  assert.match(cart, /preferredAddressId \?\?= cart\.selectedAddressId\s+addressListError\.value = true\s+cart\.selectedAddressId = null/)
  assert.match(cart, /preferredAddress\?\.id \?\? defaultAddress\?\.id \?\? storedAddress\?\.id/)
})

test('home category grids and lists pass missing paths through the image fallback', async () => {
  const home = await source('pages/index.vue')
  assert.ok(home.includes('imageSrc(getItemImage(item))'))
  assert.ok(home.includes('v-for="(item, index) in categoryItems"'))
  assert.ok(home.includes('imageSrc(brand.Brands_Image_Path)'))
})

test('category grids show whole images and align the first line of every label', async () => {
  const home = await source('pages/index.vue')
  assert.match(home, /\.directory-grid \.directory-image :deep\(img\)[^{]*\{[^}]*object-fit: contain/)
  assert.match(home, /\.directory-grid \.directory-caption \{[^}]*align-items: flex-start;[^}]*text-align: start/)
  assert.match(home, /<ArrowRightIcon aria-hidden="true"[^>]+rtl:rotate-180/)
  assert.match(home, /cataloguePosition.get\(item.id\)/)
})

test('the storefront retains native accessible choice controls and system contrast fallback', async () => {
  const cart = await source('pages/cart/index.vue')
  assert.equal(cart.match(/type="radio" name="delivery-method"/g)?.length, 2)
  const css = await source('assets/css/isc.css')
  assert.match(css, /@media \(forced-colors:none\)[\s\S]*appearance:none/)
  assert.match(css, /input\[type=radio\]\):focus-visible/)
  assert.match(css, /:checked[\s\S]*box-shadow:inset/)
})

test('customer pages use the shared storefront edges in every checkout state', async () => {
  for (const page of ['index', 'account/index', 'cart/index', 'contact', 'departments/[slug]', 'product/[slug]', 'policies/[slug]']) {
    const view = await source('pages/' + page + '.vue')
    assert.match(view, /class="[^"]*store-frame/, page)
  }
  const checkout = await source('pages/cart/checkout.vue')
  assert.equal(checkout.match(/<main[^>]*store-frame/g)?.length, 3)
})

test('access pages share a form-first layout and localized store navigation', async () => {
  for (const page of ['login', 'register', 'forgot-password', 'reset-password', 'already-verified', 'verify-error', 'verified-success']) {
    assert.match(await source('pages/' + page + '.vue'), /<AuthPanel/)
  }
  const panel = await source('components/AuthPanel.vue')
  assert.match(panel, /<main class="store-frame[^>]+>[\s\S]*<slot \/>[\s\S]*<aside/)
  assert.ok(panel.includes("localePath('/contact')"))
})

test('catalogue refinements and product identification survive layout changes', async () => {
  const listing = await source('pages/departments/[slug].vue')
  assert.match(listing, /:src="cartPhotoSource\(row, config.public.uploadsUrl\)"/)
  const drawer = await source('components/FilterDrawer.vue')
  assert.match(listing, /<FilterDrawer panel-id="product-filter-drawer"/)
  assert.match(drawer, /:aria-controls="panelId"/)
  assert.match(drawer, /showModal\(\)/)
  assert.match(drawer, /:dir\(rtl\).*--start:100%/)
  assert.match(drawer, /prefers-reduced-motion:reduce/)
  assert.match(listing, /listing.selectedCount', \{ count: refinementCount.value \}/)
  const product = await source('pages/product/[slug].vue')
  assert.match(product, /<bdi dir="ltr">{{ product.Product_Sku \|\| product.Product_Code }}<\/bdi>/)
  assert.match(product, /<dl v-if="normalizedIsActive.length"/)
  assert.match(product, /v-if="features\?\.length" class="part-specs/)
})

test('all seven account sections keep a single heading with desktop and mobile navigation', async () => {
  const page = await source('pages/account/index.vue')
  assert.match(page, /<select v-model="activeTab"/)
  assert.match(page, /:aria-current="activeTab === item.key/)
  for (const tab of ['Orders', 'Profile', 'Loyalty', 'Addresses', 'Favorites', 'Notifications', 'Tickets']) {
    const panel = await source('components/account/Account' + tab + '.vue')
    assert.equal(panel.match(/class="account-heading/g)?.length, 1, tab)
    assert.ok(page.includes('<Account' + tab))
  }
})

test('ticket column labels inherit the contrast of the shared account table header', async () => {
  const tickets = await source('components/account/AccountTickets.vue')
  const header = tickets.match(/<thead\b[^>]*>([\s\S]+?)<\/thead>/)
  assert.ok(header)
  assert.doesNotMatch(header[1], /text-slate-\d+/)
})
