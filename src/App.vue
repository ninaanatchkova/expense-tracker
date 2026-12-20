<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from 'vue-router'
import MaterialIcon from '@/components/MaterialIcon.vue'

const route = useRoute()

const links = [
  { name: 'dashboard', label: 'Expenses', icon: 'receipt_long' },
  { name: 'categories', label: 'Categories', icon: 'donut_small' },
  { name: 'products', label: 'Products', icon: 'shopping_basket' },
  { name: 'payment-methods', label: 'Paid with', icon: 'account_balance_wallet' },
]
</script>

<template>
  <main class="app">
    <nav v-if="route.meta.nav" class="app-nav" aria-label="Main">
      <RouterLink
        v-for="link in links"
        :key="link.name"
        :to="{ name: link.name }"
        class="app-nav-link"
        exact-active-class="active"
      >
        <MaterialIcon :name="link.icon" :filled="route.name === link.name" />
        {{ link.label }}
      </RouterLink>
    </nav>
    <RouterView />
  </main>
</template>

<style scoped>
.app-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding-top: 0.75rem;
}

.app-nav-link {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 2.25rem;
  padding: 0 0.875rem 0 0.625rem;
  border-radius: 999px;
  color: var(--on-surface-variant);
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
}

.app-nav-link .material-symbols-outlined {
  font-size: 1.25rem;
}

.app-nav-link:hover {
  background: color-mix(in srgb, var(--on-surface) 8%, transparent);
}

.app-nav-link.active {
  background: var(--primary-container);
  color: var(--on-primary-container);
}
</style>
