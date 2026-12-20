<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import MaterialIcon from '@/components/MaterialIcon.vue'
import { useExpensesStore } from '@/stores/expenses'
import { formatAmount } from '@/utils/money'
import { PERIODS, currenciesByUsage, periodPrefix, type Period } from '@/utils/categoryStats'
import {
  paymentMethodInfo,
  summarizePaymentMethods,
  type PaymentMethodTotal,
} from '@/utils/paymentMethods'

const store = useExpensesStore()
const route = useRoute()
const router = useRouter()

onMounted(() => {
  if (!store.loaded) store.load().catch(() => {}) // the error is shown from store.error
})

/** From ?period=, else this month. */
const period = computed<Period>({
  get: () => PERIODS.find((p) => p.value === route.query.period)?.value ?? 'this-month',
  set: (value) => router.replace({ query: { ...route.query, period: value } }),
})

const inPeriod = computed(() => {
  const prefix = periodPrefix(period.value)
  return store.expenses.filter((e) => e.date.startsWith(prefix))
})

const currencies = computed(() => currenciesByUsage(inPeriod.value))

/** From ?currency= when used in the period, else the period's most used currency. */
const currency = computed<string | undefined>({
  get: () => {
    const wanted = route.query.currency
    return currencies.value.find((c) => c === wanted) ?? currencies.value[0]
  },
  set: (value) => router.replace({ query: { ...route.query, currency: value } }),
})

const breakdown = computed(() =>
  currency.value ? summarizePaymentMethods(inPeriod.value, currency.value) : { total: 0, rows: [] },
)

const expenseCount = computed(() => breakdown.value.rows.reduce((n, r) => n + r.count, 0))

const largest = computed(() => Math.max(0, ...breakdown.value.rows.map((r) => r.amount)))

const format = (minor: number) => formatAmount(minor, currency.value ?? 'EUR')

function percent(amount: number): string {
  const total = breakdown.value.total
  if (!total) return '0%'
  const share = (amount / total) * 100
  return share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`
}

const label = (row: PaymentMethodTotal) => paymentMethodInfo(row.method)?.label ?? 'Not recorded'
const icon = (row: PaymentMethodTotal) => paymentMethodInfo(row.method)?.icon ?? 'help'

const periodLabel = computed(() => PERIODS.find((p) => p.value === period.value)!.label)
</script>

<template>
  <div class="page">
    <header class="top-bar">
      <h1>Paid with</h1>
    </header>

    <p v-if="store.error" class="banner banner-error" role="alert">
      <MaterialIcon name="error" />
      Something went wrong: {{ store.error.message }}
    </p>

    <div class="filters">
      <div class="chips" role="radiogroup" aria-label="Period">
        <button
          v-for="p in PERIODS"
          :key="p.value"
          type="button"
          role="radio"
          class="filter-chip"
          :aria-checked="p.value === period"
          @click="period = p.value"
        >
          <MaterialIcon v-if="p.value === period" name="check" />
          {{ p.label }}
        </button>
      </div>
      <label v-if="currencies.length > 1" class="currency-select">
        <span class="visually-hidden">Currency</span>
        <select v-model="currency">
          <option v-for="c in currencies" :key="c" :value="c">{{ c }}</option>
        </select>
      </label>
    </div>

    <p v-if="!store.loaded && !store.error" class="placeholder">
      <MaterialIcon name="progress_activity" /> Loading…
    </p>

    <div v-else-if="store.loaded && breakdown.rows.length === 0" class="empty">
      <MaterialIcon name="account_balance_wallet" class="empty-icon" />
      <p v-if="store.expenses.length">No expenses in {{ periodLabel.toLowerCase() }}.</p>
      <p v-else>No expenses yet.</p>
      <RouterLink :to="{ name: 'new-expense' }" class="button button-tonal">
        <MaterialIcon name="add" />
        Log an expense
      </RouterLink>
    </div>

    <template v-else-if="store.loaded">
      <section class="stat" aria-label="Total">
        <span class="stat-label"><MaterialIcon name="payments" /> {{ periodLabel }}</span>
        <span class="stat-value">{{ format(breakdown.total) }}</span>
        <span class="stat-sub">
          {{ expenseCount }} {{ expenseCount === 1 ? 'expense' : 'expenses' }}
        </span>
      </section>

      <div v-if="breakdown.total" class="share" aria-hidden="true">
        <span
          v-for="row in breakdown.rows"
          :key="row.method ?? 'none'"
          class="share-segment"
          :data-method="row.method ?? ''"
          :style="{ flexGrow: row.amount }"
        />
      </div>

      <section aria-labelledby="breakdown-heading">
        <h2 id="breakdown-heading" class="section-title">By payment method</h2>
        <ol class="method-list">
          <li
            v-for="row in breakdown.rows"
            :key="row.method ?? 'none'"
            class="method"
            :data-method="row.method ?? ''"
          >
            <div class="method-line">
              <span class="method-name">
                <span class="method-icon"><MaterialIcon :name="icon(row)" /></span>
                {{ label(row) }}
              </span>
              <span class="method-amount">{{ format(row.amount) }}</span>
            </div>
            <div
              class="bar"
              role="meter"
              :aria-valuenow="row.amount"
              aria-valuemin="0"
              :aria-valuemax="breakdown.total"
              :aria-label="`${label(row)}: ${percent(row.amount)} of total`"
            >
              <span
                class="bar-fill"
                :style="{ width: `${largest ? (row.amount / largest) * 100 : 0}%` }"
              />
            </div>
            <div class="method-sub">
              <span>{{ row.count }} {{ row.count === 1 ? 'expense' : 'expenses' }}</span>
              <span>{{ percent(row.amount) }}</span>
            </div>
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

.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  height: 2rem;
  padding: 0 0.875rem;
  border: 1px solid var(--outline);
  border-radius: 0.5rem;
  background: none;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}

.filter-chip .material-symbols-outlined {
  margin-left: -0.25rem;
  font-size: 1.125rem;
}

.filter-chip:hover {
  background: color-mix(in srgb, var(--on-surface) 6%, transparent);
}

.filter-chip[aria-checked='true'] {
  border-color: transparent;
  background: var(--primary-container);
  color: var(--on-primary-container);
}

.currency-select select {
  height: 2rem;
  padding: 0 0.5rem;
  border: 1px solid var(--outline);
  border-radius: 0.5rem;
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

.stat {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 2rem;
  padding: 1rem 1.25rem;
  border-radius: var(--radius-lg);
  background: var(--primary-container);
  color: var(--on-primary-container);
}

.stat-label {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
}

.stat-label .material-symbols-outlined {
  font-size: 1.125rem;
}

.stat-value {
  font-size: 1.5rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.stat-sub {
  font-size: 0.8125rem;
  opacity: 0.8;
}

.section-title {
  margin: 0 0 0.75rem;
  font-size: 1.125rem;
  font-weight: 600;
}

.method-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.method {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.method-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.method-name {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.method-name .material-symbols-outlined {
  font-size: 1.125rem;
  color: var(--on-surface-variant);
}

.method-amount {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.bar {
  height: 0.5rem;
  overflow: hidden;
  border-radius: 999px;
  background: var(--surface-variant);
}

.bar-fill {
  display: block;
  height: 100%;
  min-width: 0.5rem;
  border-radius: inherit;
  background: var(--primary);
}

.bar-fill {
  background: var(--pay);
}

.method-icon {
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 50%;
  background: var(--pay-container);
  color: var(--on-pay-container);
}

.method-name .method-icon .material-symbols-outlined {
  font-size: 1.125rem;
  color: inherit;
}

.share {
  display: flex;
  height: 0.75rem;
  gap: 2px;
  margin-bottom: 1.5rem;
  overflow: hidden;
  border-radius: 999px;
}

.share-segment {
  min-width: 2px;
  background: var(--pay);
}

.method-sub {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.8125rem;
  color: var(--on-surface-variant);
  font-variant-numeric: tabular-nums;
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
