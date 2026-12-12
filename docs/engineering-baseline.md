# Storefront engineering baseline

Reviewed 12 December 2026 at revision `fc56c91`. Nuxt renders the storefront. Pinia holds customer and cart state. Axios connects the cart to Laravel. Checkout reconciles payment, shipping and cart state separately from contact creation.

The release workflow in `.github/workflows/deploy-production.yml` checks the domain association file and Nginx configuration, installs dependencies, runs the Node tests, builds the frontend and checks SEO endpoints before a manual deployment.

The header and homepage use `components/SearchAutocomplete.vue`. Clearing a query failed to invalidate older results. A delayed response could reopen the menu and selecting during the debounce could use the previous product.

In `pages/cart/index.vue` the shipping form reads countries, regions, districts and cities before posting to the authenticated `/api/contacts` route. Laravel's `CustomersContactController::store` saves the contact under the authenticated customer. The original form lacked a scroll area on small screens, showed no save failure, and accepted late location responses.

All 59 existing Node tests passed. The original type check ran into a root-owned `.nuxt/nuxt.d.ts`, so follow-up checks use a separate build directory. Local environment files and the lockfile already had unrelated changes. Live payment, customer session recovery and fulfillment require separate acceptance testing.
