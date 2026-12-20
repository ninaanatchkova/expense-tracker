<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import ExpenseForm from '@/components/ExpenseForm.vue'
import MaterialIcon from '@/components/MaterialIcon.vue'
import { useExpensesStore } from '@/stores/expenses'

const router = useRouter()
const store = useExpensesStore()

// Load past expenses so the shop, category and product fields can suggest them.
onMounted(() => {
  if (!store.loaded) store.load().catch(() => {})
})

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
      <h1>Log expense</h1>
    </header>

    <ExpenseForm @saved="close" @cancel="close" />
  </div>
</template>
