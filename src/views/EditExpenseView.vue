<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import ExpenseForm from '@/components/ExpenseForm.vue'
import MaterialIcon from '@/components/MaterialIcon.vue'
import { useExpensesStore } from '@/stores/expenses'

const props = defineProps<{ id: string }>()

const router = useRouter()
const store = useExpensesStore()

onMounted(() => {
  if (!store.loaded) store.load().catch(() => {})
})

const expense = computed(() => store.expenses.find((e) => e.id === props.id))

function close() {
  router.push({ name: 'dashboard' })
}
</script>

<template>
  <div class="page">
    <header class="top-bar">
      <button type="button" class="icon-button" aria-label="Back to expenses" @click="close">
        <MaterialIcon name="arrow_back" />
      </button>
      <h1>Edit expense</h1>
    </header>

    <p v-if="store.error" class="banner banner-error" role="alert">
      <MaterialIcon name="error" />
      Something went wrong: {{ store.error.message }}
    </p>

    <ExpenseForm
      v-if="expense"
      :key="expense.id"
      :expense="expense"
      @saved="close"
      @cancel="close"
    />
    <p v-else-if="!store.loaded" class="placeholder">Loading…</p>
    <div v-else class="missing">
      <p>This expense doesn't exist or has been deleted.</p>
      <RouterLink :to="{ name: 'dashboard' }" class="button button-tonal">
        <MaterialIcon name="arrow_back" />
        Back to expenses
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.placeholder,
.missing {
  color: var(--on-surface-variant);
}

.missing {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
}
</style>
