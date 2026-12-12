# Storefront engineering baseline

Reviewed 12 December 2026 at revision `fc56c91`. Nuxt renders the storefront. Pinia holds customer and cart state. Axios connects the cart to Laravel. Checkout reconciles payment, shipping and cart state separately from contact creation.

The release workflow in `.github/workflows/deploy-production.yml` checks the domain association file and Nginx configuration, installs dependencies, runs the Node tests, builds the frontend and checks SEO endpoints before a manual deployment.

The header and homepage use `components/SearchAutocomplete.vue`. Clearing a query failed to invalidate older results. A delayed response could reopen the menu and selecting during the debounce could use the previous product.

In `pages/cart/index.vue` the shipping form reads countries, regions, districts and cities before posting to the authenticated `/api/contacts` route. Laravel's `CustomersContactController::store` saves the contact under the authenticated customer. The original form lacked a scroll area on small screens, showed no save failure, and accepted late location responses.

All 59 existing Node tests passed. The original type check ran into a root-owned `.nuxt/nuxt.d.ts`, so follow-up checks use a separate build directory. Local environment files and the lockfile already had unrelated changes. Live payment, customer session recovery and fulfillment require separate acceptance testing.

## Checkout and search checks on 12 December 2026

The clean baseline had 29 Vue type diagnostics. After correcting the cart's browser timer type, 28 remain in unchanged files. There are 16 in `composables/useOrderConfirmPdf.ts`, 10 in `pages/cart/checkout.vue` and one each in `components/account/AccountProfile.vue` and `composables/useAmwalCheckoutTabLease.ts`. No diagnostic refers to a changed file. The package has no separate lint or format script.

A clean install from the committed lockfile, all 72 Node tests, the Nuxt build, the SEO smoke test, the Apple domain association checksum and whitespace checks passed. Temporary local filesystem I/O errors interrupted the first attempt. Recovered sources were compared with the isolated build. The build warned about browser data age and Tailwind source maps. Nginx was unchanged and its Docker validation was not repeated.

Local Chromium checks used synthetic customers and API responses. They covered product and category selection, keyboard search, stale replies, address validation failures, retry, quote selection, Arabic and small screens. Delaying the shared layout reproduced a hydration mismatch when client data arrived before the header. The session plugin now waits for Nuxt readiness and leaves the initial cart read to the cart page. With the same delayed layout, both 0 and 35 points rendered without the mismatch, with one cart read instead of two. An authenticated production smoke test and Sentry review remain outside this evidence.

CodeRabbit reviewed the seven-file change at `0bb7dee`. Its one finding concerned loss of the address selection on a temporary API error. A follow-up preserves the preference until it can be matched against the available addresses. A separate homepage check found an invalid image request for a category without an image, so missing paths now use the existing placeholder. The follow-up was checked locally.
