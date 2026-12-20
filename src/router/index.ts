import { createRouter, createWebHistory } from 'vue-router'
import DashboardView from '@/views/DashboardView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'dashboard', component: DashboardView, meta: { nav: true } },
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
      meta: { nav: true },
    },
    {
      path: '/categories',
      name: 'categories',
      component: () => import('@/views/CategoriesView.vue'),
      meta: { nav: true },
    },
    {
      path: '/payment-methods',
      name: 'payment-methods',
      component: () => import('@/views/PaymentMethodsView.vue'),
      meta: { nav: true },
    },
  ],
})

declare module 'vue-router' {
  interface RouteMeta {
    /** Show the app navigation on this page. */
    nav?: boolean
  }
}

export default router
