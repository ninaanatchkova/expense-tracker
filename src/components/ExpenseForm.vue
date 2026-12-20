<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import AmountInput from './AmountInput.vue'
import AutocompleteInput from './AutocompleteInput.vue'
import MaterialIcon from './MaterialIcon.vue'
import TimestampField from './TimestampField.vue'
import { useExpensesStore } from '@/stores/expenses'
import type { Expense } from '@/storage'
import { amountToInput, DEFAULT_CURRENCY, parseAmount } from '@/utils/money'
import { splitLocalDateTime, toLocalDateTime } from '@/utils/datetime'

/**
 * Logs a new expense, or edits `expense` when given. Fields are initialised
 * once from `expense`; remount (e.g. with a :key) to load a different one.
 */
const props = withDefaults(defineProps<{ expense?: Expense; currency?: string }>(), {
  expense: undefined,
  currency: DEFAULT_CURRENCY,
})
const emit = defineEmits<{ saved: [expense: Expense]; cancel: [] }>()

const store = useExpensesStore()

const form = ref<HTMLFormElement>()
const original = props.expense
const currency = original?.currency ?? props.currency
/** null = use the time the form is saved. */
const timestamp = ref<string | null>(original ? `${original.date}T${original.time}` : null)
const shop = ref(original?.shop ?? '')
const category = ref(original?.category ?? '')
const amountText = ref(original ? amountToInput(original.amount, original.currency) : '')

const submitted = ref(false)
const saving = ref(false)
const saveError = ref<string | null>(null)

const amount = computed(() => parseAmount(amountText.value, currency))

interface FieldErrors {
  shop?: string
  category?: string
  amount?: string
}

const errors = computed<FieldErrors>(() => ({
  shop: shop.value.trim() ? undefined : 'Enter the shop name',
  category: category.value.trim() ? undefined : 'Enter a category',
  amount: !amountText.value.trim()
    ? 'Enter the amount'
    : amount.value === null
      ? 'Enter a valid amount, e.g. 12.50'
      : amount.value === 0
        ? 'The amount must be more than zero'
        : undefined,
}))

/** Errors are only shown once the user has tried to save. */
const shown = computed<FieldErrors>(() => (submitted.value ? errors.value : {}))
const isValid = computed(() => Object.values(errors.value).every((e) => e === undefined))

async function submit() {
  submitted.value = true
  saveError.value = null
  if (!isValid.value || amount.value === null) {
    await nextTick()
    form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }

  saving.value = true
  try {
    const { date, time } = splitLocalDateTime(timestamp.value ?? toLocalDateTime(new Date()))
    const fields = {
      amount: amount.value,
      shop: shop.value.trim(),
      category: category.value.trim(),
      date,
      time,
    }
    const expense = original
      ? await store.update(original.id, fields)
      : await store.add({ ...fields, currency })
    emit('saved', expense)
  } catch (error) {
    saveError.value = error instanceof Error ? error.message : String(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form ref="form" class="expense-form" novalidate @submit.prevent="submit">
    <TimestampField v-model="timestamp" />

    <AutocompleteInput
      v-model="shop"
      label="Shop"
      icon="storefront"
      placeholder="Where did you spend it?"
      :suggestions="store.shops"
      :error="shown.shop"
    />

    <AutocompleteInput
      v-model="category"
      label="Category"
      icon="category"
      suggestion-icon="label"
      placeholder="e.g. Groceries"
      :suggestions="store.categories"
      :error="shown.category"
    />

    <AmountInput
      v-model="amountText"
      label="Total amount"
      :currency="currency"
      :error="shown.amount"
    />

    <p v-if="saveError" class="banner banner-error" role="alert">
      <MaterialIcon name="error" />
      Couldn't save the expense: {{ saveError }}
    </p>

    <div class="actions">
      <button type="button" class="button button-text" @click="emit('cancel')">Cancel</button>
      <button type="submit" class="button button-filled" :disabled="saving">
        <MaterialIcon :name="saving ? 'progress_activity' : 'check'" :class="{ spin: saving }" />
        {{ saving ? 'Saving…' : original ? 'Save changes' : 'Save expense' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.expense-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
