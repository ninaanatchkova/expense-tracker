<script setup lang="ts">
import { computed, reactive } from 'vue'
import { RouterLink } from 'vue-router'
import MaterialIcon from './MaterialIcon.vue'
import type { Expense } from '@/storage'
import { formatDayHeading, formatTime } from '@/utils/datetime'
import { formatAmount } from '@/utils/money'
import { formatQuantity } from '@/utils/quantity'
import { formatUnitPrice } from '@/utils/products'
import { paymentMethodInfo } from '@/utils/paymentMethods'
import type { ProductLine } from '@/storage'

/** Expenses grouped by day. Expects them already sorted newest first. */
const props = defineProps<{ expenses: Expense[] }>()
const emit = defineEmits<{ delete: [expense: Expense] }>()

interface Day {
  date: string
  expenses: Expense[]
  totals: Record<string, number>
}

const days = computed(() => {
  const byDate = new Map<string, Day>()
  for (const expense of props.expenses) {
    let day = byDate.get(expense.date)
    if (!day) byDate.set(expense.date, (day = { date: expense.date, expenses: [], totals: {} }))
    day.expenses.push(expense)
    day.totals[expense.currency] = (day.totals[expense.currency] ?? 0) + expense.amount
  }
  return [...byDate.values()]
})

/** Accessible name for a row's actions, e.g. "Lidl expense of €23.40". */
function describe(expense: Expense): string {
  return `${expense.shop || 'unknown shop'} expense of ${formatAmount(expense.amount, expense.currency)}`
}

/** E.g. "3 items · €1.20 / item" or "500 gr · €3.98 / kg". */
function describeQuantity(product: ProductLine, currency: string): string {
  const { quantity, unitPrice } = product
  if (!quantity) return ''
  const amount = formatQuantity(quantity)
  return unitPrice === undefined
    ? amount
    : `${amount} · ${formatUnitPrice(unitPrice, quantity.unit, currency)}`
}

/** Products shown before "Show more". */
const PRODUCT_PREVIEW = 3

/** Ids of expenses whose full product list is shown. */
const expanded = reactive(new Set<string>())

function visibleProducts(expense: Expense) {
  return expanded.has(expense.id) ? expense.products : expense.products.slice(0, PRODUCT_PREVIEW)
}

function toggleProducts(id: string) {
  if (expanded.has(id)) expanded.delete(id)
  else expanded.add(id)
}

function formatTotals(totals: Record<string, number>): string {
  return Object.entries(totals)
    .map(([currency, amount]) => formatAmount(amount, currency))
    .join(' + ')
}
</script>

<template>
  <div class="expense-list">
    <section v-for="day in days" :key="day.date" class="day">
      <header class="day-header">
        <h3>{{ formatDayHeading(day.date) }}</h3>
        <span class="day-total">{{ formatTotals(day.totals) }}</span>
      </header>
      <ul class="day-list">
        <li v-for="expense in day.expenses" :key="expense.id" class="expense">
          <span class="avatar" :data-method="expense.paymentMethod">
            <MaterialIcon name="receipt_long" />
          </span>
          <div class="details">
            <span class="shop">{{ expense.shop || 'Unknown shop' }}</span>
            <span class="meta">
              <span
                v-if="paymentMethodInfo(expense.paymentMethod)"
                class="chip method"
                :data-method="expense.paymentMethod"
              >
                <MaterialIcon :name="paymentMethodInfo(expense.paymentMethod)!.icon" />
                {{ paymentMethodInfo(expense.paymentMethod)!.label }}
              </span>
              <span v-for="category in expense.categories" :key="category" class="chip">{{
                category
              }}</span>
              <time :datetime="`${expense.date}T${expense.time}`">{{
                formatTime(expense.date, expense.time)
              }}</time>
            </span>
          </div>
          <span class="amount">{{ formatAmount(expense.amount, expense.currency) }}</span>
          <span class="row-actions">
            <RouterLink
              :to="{ name: 'edit-expense', params: { id: expense.id } }"
              class="icon-button"
              :aria-label="`Edit ${describe(expense)}`"
              title="Edit"
            >
              <MaterialIcon name="edit" />
            </RouterLink>
            <button
              type="button"
              class="icon-button delete"
              :aria-label="`Delete ${describe(expense)}`"
              title="Delete"
              @click="emit('delete', expense)"
            >
              <MaterialIcon name="delete" />
            </button>
          </span>
          <div v-if="expense.products.length" class="products">
            <ul
              :id="`products-${expense.id}`"
              :aria-label="`Products bought at ${expense.shop || 'unknown shop'}`"
            >
              <li
                v-for="(product, index) in visibleProducts(expense)"
                :key="`${index}-${product.name}`"
                class="product"
              >
                <span class="product-name">{{ product.name }}</span>
                <span v-if="product.quantity" class="product-quantity">{{
                  describeQuantity(product, expense.currency)
                }}</span>
                <span class="product-price">{{
                  formatAmount(product.amount, expense.currency)
                }}</span>
              </li>
            </ul>
            <button
              v-if="expense.products.length > PRODUCT_PREVIEW"
              type="button"
              class="products-toggle"
              :aria-expanded="expanded.has(expense.id)"
              :aria-controls="`products-${expense.id}`"
              @click="toggleProducts(expense.id)"
            >
              <MaterialIcon :name="expanded.has(expense.id) ? 'expand_less' : 'expand_more'" />
              {{
                expanded.has(expense.id)
                  ? 'Show less'
                  : `Show ${expense.products.length - PRODUCT_PREVIEW} more`
              }}
            </button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.expense-list {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.day-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-inline: 0.25rem;
  margin-bottom: 0.5rem;
  color: var(--on-surface-variant);
}

.day-header h3 {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  letter-spacing: 0.01em;
}

.day-total {
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

.day-list {
  margin: 0;
  padding: 0;
  list-style: none;
  background: var(--surface-raised);
  border: 1px solid var(--outline-variant);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.expense {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  column-gap: 1rem;
  padding: 0.75rem 0.5rem 0.75rem 1rem;
}

.row-actions {
  display: flex;
  flex: none;
  margin-left: -0.5rem;
}

.icon-button {
  width: 2.25rem;
  height: 2.25rem;
}

.icon-button .material-symbols-outlined {
  font-size: 1.25rem;
}

.icon-button.delete:hover {
  color: var(--error);
}

.expense + .expense {
  border-top: 1px solid var(--outline-variant);
}

.avatar {
  display: grid;
  place-items: center;
  flex: none;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
  background: var(--primary-container);
  color: var(--on-primary-container);
}

.avatar[data-method] {
  background: var(--pay-container);
  color: var(--on-pay-container);
}

.details {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
  min-width: 0;
}

.shop {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  row-gap: 0.25rem;
  gap: 0.5rem;
  font-size: 0.8125rem;
  color: var(--on-surface-variant);
}

.chip {
  padding: 0.0625rem 0.5rem;
  border-radius: 999px;
  background: var(--surface-variant);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chip.method {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding-left: 0.375rem;
  background: var(--pay-container);
  color: var(--on-pay-container);
  font-weight: 500;
}

.chip.method .material-symbols-outlined {
  font-size: 0.9375rem;
}

.amount {
  flex: none;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.products {
  /* under the details, with prices lined up with the expense amount */
  grid-column: 2 / 4;
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px dashed var(--outline-variant);
  font-size: 0.8125rem;
}

.products ul {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.product {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.product-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-quantity {
  flex: none;
  color: var(--on-surface-variant);
}

.product-price {
  flex: none;
  margin-left: auto;
  padding-left: 0.5rem;
  font-variant-numeric: tabular-nums;
}

.products-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.125rem;
  margin: 0.25rem 0 0 -0.25rem;
  padding: 0.125rem 0.5rem 0.125rem 0.25rem;
  border: none;
  border-radius: 999px;
  background: none;
  color: var(--primary);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
}

.products-toggle:hover {
  background: color-mix(in srgb, var(--primary) 10%, transparent);
}

.products-toggle .material-symbols-outlined {
  font-size: 1.125rem;
}
</style>
