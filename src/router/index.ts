import { createRouter, createWebHistory } from 'vue-router'
import DashboardView from '@/views/DashboardView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'dashboard', component: DashboardView },
    {
      path: '/expenses/new',
      name: 'new-expense',
      component: () => import('@/views/NewExpenseView.vue'),
    },
    {
      path: '/expenses/:id/edit',
      name: 'edit-expense',
      component: () => import('@/views/EditExpenseView.vue'),
      props: true,
    },
    {
      path: '/products',
      name: 'products',
      component: () => import('@/views/ProductsView.vue'),
    },
  ],
})

export default router
