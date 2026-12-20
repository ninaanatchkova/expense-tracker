<script setup lang="ts">
import { ref, useId } from 'vue'
import MaterialIcon from './MaterialIcon.vue'
import type { QuantityUnit } from '@/storage'
import { QUANTITY_UNITS } from '@/utils/quantity'

/**
 * A quantity with its unit. v-model is the raw text (parse with
 * parseQuantity); v-model:unit is the selected unit.
 */
withDefaults(defineProps<{ label?: string; error?: string }>(), {
  label: 'Quantity',
  error: undefined,
})
const model = defineModel<string>({ required: true })
const unit = defineModel<QuantityUnit>('unit', { required: true })

const id = useId()
const errorId = `${id}-error`
const input = ref<HTMLInputElement>()

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="field" :class="{ invalid: !!error }">
    <label :for="id" class="field-label">{{ label }}</label>
    <div class="field-control">
      <MaterialIcon name="scale" class="field-leading" />
      <input
        :id="id"
        ref="input"
        v-model="model"
        class="quantity"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        placeholder="1"
        :aria-invalid="!!error"
        :aria-describedby="error ? errorId : undefined"
      />
      <select v-model="unit" class="unit" :aria-label="`${label} unit`">
        <option v-for="u in QUANTITY_UNITS" :key="u.value" :value="u.value">{{ u.label }}</option>
      </select>
    </div>
    <p v-if="error" :id="errorId" class="field-error">
      <MaterialIcon name="error" />
      {{ error }}
    </p>
  </div>
</template>

<style scoped>
.quantity {
  font-variant-numeric: tabular-nums;
}

.unit {
  flex: none;
  align-self: stretch;
  margin: 0.375rem;
  padding: 0 0.5rem;
  border: none;
  border-radius: calc(var(--radius) - 0.25rem);
  background: var(--surface-variant);
  color: inherit;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}

.unit:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 0;
}
</style>
