<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import MaterialIcon from './MaterialIcon.vue'
import type { Expense } from '@/storage'
import { formatDayHeading, formatTime } from '@/utils/datetime'
import { formatAmount } from '@/utils/money'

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
      <ul>
        <li v-for="expense in day.expenses" :key="expense.id" class="expense">
          <span class="avatar">
            <MaterialIcon name="receipt_long" />
          </span>
          <div class="details">
            <span class="shop">{{ expense.shop || 'Unknown shop' }}</span>
            <span class="meta">
              <span class="chip">{{ expense.category }}</span>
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

ul {
  margin: 0;
  padding: 0;
  list-style: none;
  background: var(--surface-raised);
  border: 1px solid var(--outline-variant);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.expense {
  display: flex;
  align-items: center;
  gap: 1rem;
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
  align-items: center;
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

.amount {
  flex: none;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
