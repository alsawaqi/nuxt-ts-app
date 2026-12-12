import { watch } from 'vue'
import { useCartStore } from '~/stores/cart'
import { useLoyaltyStore } from '~/stores/loyalty'
import { useUserStore } from '~/stores/user'

export default defineNuxtPlugin(() => {
  const cart = useCartStore()
  const loyalty = useLoyaltyStore()
  const userStore = useUserStore()

  // The header starts with the server-rendered points and cart count.
  // Wait for the async layout before applying customer-specific updates.
  onNuxtReady(() => {
    watch(
      () => userStore.isAuthenticated,
      async (authed, previousAuth) => {
        // The cart page loads after mount and checks payment recovery first.
        // A competing response here can change server-rendered rows during hydration.
        const onCartPage = ['/cart', '/cart/'].includes(window.location.pathname)
        if (previousAuth !== undefined || !onCartPage) {
          try {
            await cart.loadCart()
          } catch (error) {
            console.error('Failed to initialize cart:', error)
          }
        }

        if (authed) {
          await loyalty.refresh()
        } else {
          loyalty.clear()
        }
      },
      { immediate: true },
    )
  })
})
