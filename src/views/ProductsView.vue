<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import MaterialIcon from '@/components/MaterialIcon.vue'
import PriceChart from '@/components/PriceChart.vue'
import { useExpensesStore } from '@/stores/expenses'
import { formatAmount } from '@/utils/money'
import {
  basisSuffix,
  priceUnits,
  shopsByUsage,
  summarizeProducts,
  type ProductSummary,
} from '@/utils/productStats'

const store = useExpensesStore()
const route = useRoute()
const router = useRouter()

onMounted(() => {
  if (!store.loaded) store.load().catch(() => {}) // the error is shown from store.error
})

const products = computed(() => summarizeProducts(store.expenses))

/** The product whose prices are charted: from ?product=, else the most bought. */
const selected = computed<ProductSummary | undefined>(() => {
  const key = typeof route.query.product === 'string' ? route.query.product : ''
  return products.value.find((p) => p.key === key) ?? products.value[0]
})

function select(product: ProductSummary) {
  router.replace({ query: { ...route.query, product: product.key } })
}

const units = computed(() => (selected.value ? priceUnits(selected.value.purchases) : []))
const unitIndex = ref(0)
watch(selected, () => (unitIndex.value = 0))
const unit = computed(() => units.value[unitIndex.value] ?? units.value[0])

const chartedPurchases = computed(() =>
  (selected.value?.purchases ?? []).filter(
    (p) => p.currency === unit.value?.currency && p.basis === unit.value?.basis,
  ),
)

/** Lowest, highest and latest price in the product's main currency and basis. */
function priceSummary(product: ProductSummary) {
  const main = priceUnits(product.purchases)[0]!
  const prices = product.purchases
    .filter((p) => p.currency === main.currency && p.basis === main.basis)
    .map((p) => p.unitPrice)
  const format = (minor: number) => formatAmount(minor, main.currency) + basisSuffix(main.basis)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return {
    latest: format(prices.at(-1)!),
    range: min === max ? null : `${format(min)} – ${format(max)}`,
  }
}

const unitLabel = (u: { currency: string; basis: string }) => `${u.currency} per ${u.basis}`
</script>

<template>
  <div class="page">
    <header class="top-bar">
      <RouterLink :to="{ name: 'dashboard' }" class="icon-button" aria-label="Back to expenses">
        <MaterialIcon name="arrow_back" />
      </RouterLink>
      <h1>Products</h1>
    </header>

    <p v-if="store.error" class="banner banner-error" role="alert">
      <MaterialIcon name="error" />
      Something went wrong: {{ store.error.message }}
    </p>

    <p v-if="!store.loaded && !store.error" class="placeholder">
      <MaterialIcon name="progress_activity" /> Loading…
    </p>

    <div v-else-if="store.loaded && products.length === 0" class="empty">
      <MaterialIcon name="shopping_basket" class="empty-icon" />
      <p>No products yet. Add products to an expense to track how often you buy them.</p>
      <RouterLink :to="{ name: 'new-expense' }" class="button button-tonal">
        <MaterialIcon name="add" />
        Log an expense
      </RouterLink>
    </div>

    <template v-else-if="selected">
      <section class="card" aria-labelledby="chart-heading">
        <div class="card-header">
          <h2 id="chart-heading" class="section-title">{{ selected.name }} price</h2>
          <label v-if="units.length > 1" class="unit-select">
            <span class="visually-hidden">Price unit</span>
            <select v-model="unitIndex">
              <option v-for="(u, i) in units" :key="unitLabel(u)" :value="i">
                {{ unitLabel(u) }}
              </option>
            </select>
          </label>
        </div>
        <PriceChart
          v-if="unit"
          :key="selected.key"
          :purchases="chartedPurchases"
          :currency="unit.currency"
          :basis="unit.basis"
          :shops="shopsByUsage(selected.purchases)"
        />
      </section>

      <section aria-labelledby="list-heading">
        <h2 id="list-heading" class="section-title">Most bought</h2>
        <ol class="product-list">
          <li v-for="(product, index) in products" :key="product.key">
            <button
              type="button"
              class="product"
              :aria-pressed="product.key === selected.key"
              @click="select(product)"
            >
              <span class="rank">{{ index + 1 }}</span>
              <span class="product-main">
                <span class="product-name">{{ product.name }}</span>
                <span class="product-sub">
                  Bought {{ product.count }} {{ product.count === 1 ? 'time' : 'times' }}
                  <template v-if="priceSummary(product).range">
                    · {{ priceSummary(product).range }}
                  </template>
                </span>
              </span>
              <span class="product-price">{{ priceSummary(product).latest }}</span>
            </button>
          </li>
        </ol>
      </section>
    </template>
  </div>
</template>

<style scoped>
.page {
  padding-bottom: 2rem;
}

.section-title {
  margin: 0 0 0.75rem;
  font-size: 1.125rem;
  font-weight: 600;
}

.card {
  margin-bottom: 2rem;
  padding: 1rem 1.25rem 1.25rem;
  border-radius: var(--radius-lg);
  background: var(--surface-raised);
  box-shadow: var(--shadow-2);
}

.card-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}

.unit-select select {
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--outline);
  border-radius: var(--radius);
  background: var(--surface-raised);
  color: inherit;
  font: inherit;
  font-size: 0.875rem;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.product-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.product {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  width: 100%;
  padding: 0.625rem 0.75rem;
  border: none;
  border-radius: var(--radius);
  background: none;
  text-align: left;
  cursor: pointer;
}

.product:hover {
  background: color-mix(in srgb, var(--on-surface) 6%, transparent);
}

.product[aria-pressed='true'] {
  background: var(--primary-container);
  color: var(--on-primary-container);
}

.rank {
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  background: var(--surface-variant);
  color: var(--on-surface-variant);
  font-size: 0.875rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  flex: none;
}

.product-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.product-name {
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-sub {
  font-size: 0.8125rem;
  opacity: 0.8;
  font-variant-numeric: tabular-nums;
}

.product-price {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.placeholder {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--on-surface-variant);
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 1rem;
  border: 1px dashed var(--outline);
  border-radius: var(--radius-lg);
  color: var(--on-surface-variant);
  text-align: center;
}

.empty p {
  margin: 0;
}

.empty-icon {
  font-size: 3rem;
}
</style>
