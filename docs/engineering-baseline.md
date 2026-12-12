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

## Storefront release verification on 12 December 2026

Reproduced the 28 remaining diagnostics on the locked dependencies at `026407e` and cleared them in `2b2af37`. Type checking passed without relaxing the compiler configuration. The PDF column tuple and browser timer edits preserve runtime behavior. The checkout checks now use the actual numeric fields and the existing totals helper documents its inputs. Profile saves show validated messages from HTTP 422 responses and a localized fallback on service errors.

A signed-in direct visit to each of Profile, Addresses and Favorites produced HTTP 500 in the built app. All three called the browser notification library during server rendering. They now receive notifications through the client plugin. The built-app checks exercise each protected tab with a synthetic account. All three returned 200 and a guest profile request redirected to login. A mobile browser test verified a rejected edit, an internal error with safe feedback and a successful retry and reload using only simulated data.

The clean release passed vue-tsc, 73 Node tests, Nuxt production build, SEO and account smoke tests, the Apple association checksum and Git whitespace checks. Sample PDFs with 1 and 50 items opened correctly using fallback graphics. The storefront has no dedicated lint or format command. Live payment and fulfillment remain a separate sandbox check.
