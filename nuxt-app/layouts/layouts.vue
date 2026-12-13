<script setup lang="ts">
import Footer from '~/layouts/inc/footer.vue'
import Header from '~/layouts/inc/header.vue'

const { dir } = useStorefrontLocale()
</script>
<template>
 <div class="isc-shop min-h-screen flex flex-col bg-[#f6f8fc] text-slate-800" :dir="dir">
    <div class="store-services border-b border-slate-200 bg-slate-50 text-slate-700">
      <StoreServiceMarks compact class="store-frame py-1" />
    </div>
    <Header />
    <div class="flex-1">
      <slot />
    </div>
    <Footer />
 </div>
</template>
