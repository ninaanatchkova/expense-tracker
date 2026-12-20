<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import MaterialIcon from './MaterialIcon.vue'
import { currencySymbol, minorDigits } from '@/utils/money'

/** Text entry for a money amount. v-model is the raw text; parse with parseAmount. */
const props = withDefaults(
  defineProps<{
    label?: string
    currency: string
    error?: string
    icon?: string
    /** Helper text shown under the field while there is no error. */
    hint?: string
    /** Overrides the default "0.00" placeholder, e.g. to show a value used when blank. */
    placeholder?: string
  }>(),
  { label: 'Amount', error: undefined, icon: 'payments', hint: undefined, placeholder: undefined },
)
const model = defineModel<string>({ required: true })

const id = useId()
const errorId = `${id}-error`
const hintId = `${id}-hint`
const input = ref<HTMLInputElement>()

const symbol = computed(() => currencySymbol(props.currency))
const placeholder = computed(() => {
  if (props.placeholder !== undefined) return props.placeholder
  const digits = minorDigits(props.currency)
  return digits > 0 ? `0.${'0'.repeat(digits)}` : '0'
})

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="field" :class="{ invalid: !!error }">
    <label :for="id" class="field-label">{{ label }}</label>
    <div class="field-control">
      <MaterialIcon :name="icon" class="field-leading" />
      <input
        :id="id"
        ref="input"
        v-model="model"
        class="amount"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        :placeholder="placeholder"
        :aria-invalid="!!error"
        :aria-describedby="error ? errorId : hint ? hintId : undefined"
      />
      <span class="currency" :title="currency">{{ symbol }}</span>
    </div>
    <p v-if="error" :id="errorId" class="field-error">
      <MaterialIcon name="error" />
      {{ error }}
    </p>
    <p v-else-if="hint" :id="hintId" class="field-hint" aria-live="polite">{{ hint }}</p>
  </div>
</template>

<style scoped>
.amount {
  font-variant-numeric: tabular-nums;
  font-size: 1.25rem;
  font-weight: 500;
}

.currency {
  padding-inline: 0.25rem 1rem;
  color: var(--on-surface-variant);
  font-weight: 500;
}
</style>
