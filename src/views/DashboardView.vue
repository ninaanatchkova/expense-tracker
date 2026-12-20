<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import ExpenseList from '@/components/ExpenseList.vue'
import MaterialIcon from '@/components/MaterialIcon.vue'
import SnackBar from '@/components/SnackBar.vue'
import type { Expense } from '@/storage'
import { useExpensesStore } from '@/stores/expenses'
import { formatAmount } from '@/utils/money'
import { toLocalDateTime } from '@/utils/datetime'

const store = useExpensesStore()

onMounted(() => {
  if (!store.loaded) store.load().catch(() => {}) // the error is shown from store.error
})

const thisMonth = computed(() => {
  const month = toLocalDateTime(new Date()).slice(0, 7)
  const sums: Record<string, number> = {}
  for (const e of store.expenses) {
    if (e.date.startsWith(month)) sums[e.currency] = (sums[e.currency] ?? 0) + e.amount
  }
  return sums
})

/** The most recently deleted expense, offered for undo. */
const deleted = ref<Expense | null>(null)

async function remove(expense: Expense) {
  try {
    await store.remove(expense.id)
    deleted.value = expense
  } catch {
    // shown from store.error
  }
}

async function undo() {
  const expense = deleted.value
  deleted.value = null
  if (expense) await store.restore(expense.id).catch(() => {})
}

function formatTotals(totals: Record<string, number>): string[] {
  const entries = Object.entries(totals)
  return entries.length
    ? entries.map(([currency, amount]) => formatAmount(amount, currency))
    : ['—']
}
</script>

<template>
  <div class="page">
    <header class="top-bar">
      <h1>Expenses</h1>
      <RouterLink
        :to="{ name: 'products' }"
        class="icon-button top-bar-action"
        aria-label="Products and prices"
        title="Products and prices"
      >
        <MaterialIcon name="shopping_basket" />
      </RouterLink>
    </header>

    <p v-if="store.error" class="banner banner-error" role="alert">
      <MaterialIcon name="error" />
      Something went wrong: {{ store.error.message }}
    </p>

    <section class="summary" aria-label="Summary">
      <div class="stat">
        <span class="stat-label"><MaterialIcon name="calendar_month" /> This month</span>
        <span v-for="total in formatTotals(thisMonth)" :key="total" class="stat-value">{{
          total
        }}</span>
      </div>
      <div class="stat">
        <span class="stat-label"><MaterialIcon name="account_balance_wallet" /> All time</span>
        <span v-for="total in formatTotals(store.totals)" :key="total" class="stat-value">{{
          total
        }}</span>
        <span class="stat-sub">
          {{ store.expenses.length }} {{ store.expenses.length === 1 ? 'expense' : 'expenses' }}
        </span>
      </div>
    </section>

    <section aria-labelledby="history-heading">
      <h2 id="history-heading" class="section-title">History</h2>

      <p v-if="!store.loaded && !store.error" class="placeholder">
        <MaterialIcon name="progress_activity" /> Loading…
      </p>
      <div v-else-if="store.loaded && store.expenses.length === 0" class="empty">
        <MaterialIcon name="receipt_long" class="empty-icon" />
        <p>No expenses yet.</p>
        <RouterLink :to="{ name: 'new-expense' }" class="button button-tonal">
          <MaterialIcon name="add" />
          Log your first expense
        </RouterLink>
      </div>
      <ExpenseList v-else :expenses="store.expenses" @delete="remove" />
    </section>

    <SnackBar
      v-if="deleted"
      :message="`Deleted ${deleted.shop || 'expense'}`"
      action-label="Undo"
      @action="undo"
      @dismiss="deleted = null"
    />

    <RouterLink :to="{ name: 'new-expense' }" class="fab">
      <MaterialIcon name="add" />
      <span class="fab-label">Log expense</span>
    </RouterLink>
  </div>
</template>

<style scoped>
.top-bar-action {
  margin-left: auto;
}

.page {
  padding-bottom: 6rem; /* room for the floating button */
}

.summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  gap: 0.75rem;
  margin-bottom: 2rem;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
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

.fab {
  position: fixed;
  right: max(1.5rem, calc((100vw - var(--page-width)) / 2 + 1.5rem));
  bottom: 1.5rem;
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  height: 3.5rem;
  padding: 0 1.25rem 0 1rem;
  border-radius: 1rem;
  background: var(--primary);
  color: var(--on-primary);
  font-weight: 500;
  text-decoration: none;
  box-shadow: var(--shadow-3);
}

.fab:hover {
  filter: brightness(1.08);
}
</style>
