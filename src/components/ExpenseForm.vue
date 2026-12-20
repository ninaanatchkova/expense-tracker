<script setup lang="ts">
import { computed, nextTick, reactive, ref, useId, watchEffect } from 'vue'
import AmountInput from './AmountInput.vue'
import AutocompleteInput from './AutocompleteInput.vue'
import MaterialIcon from './MaterialIcon.vue'
import QuantityInput from './QuantityInput.vue'
import TagInput from './TagInput.vue'
import TimestampField from './TimestampField.vue'
import { useExpensesStore } from '@/stores/expenses'
import { PRICE_BASIS, unitPriceOf } from '@/storage'
import type { CategoryAmount, Expense, PaymentMethod, ProductLine, QuantityUnit } from '@/storage'
import { amountToInput, DEFAULT_CURRENCY, formatAmount, parseAmount } from '@/utils/money'
import { splitLocalDateTime, toLocalDateTime } from '@/utils/datetime'
import { formatUnitPrice, priceFields, priceFromRecord, priceInput } from '@/utils/products'
import { DEFAULT_PAYMENT_METHOD, PAYMENT_METHODS } from '@/utils/paymentMethods'
import { DEFAULT_QUANTITY_UNIT, formatQuantity, parseQuantity } from '@/utils/quantity'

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
const categories = ref<string[]>([...(original?.categories ?? [])])
const amountText = ref(original ? amountToInput(original.amount, original.currency) : '')
/** Empty only when editing an expense logged before payment methods were recorded. */
const paymentMethod = ref<PaymentMethod | ''>(
  original ? (original.paymentMethod ?? '') : DEFAULT_PAYMENT_METHOD,
)
const paymentMethodId = useId()

/* Optional breakdown */

type Tab = 'categories' | 'products'
interface ProductRow {
  id: number
  name: string
  amountText: string
  quantityText: string
  unit: QuantityUnit
  /** One of `categories`, or '' for none. */
  category: string
  /** The price is filled in from past purchases until the user types one. */
  autoPrice: boolean
  /** Quantity/unit and category hold values prefilled from a past purchase. */
  autoQuantity: boolean
  autoCategory: boolean
  /** The (lowercased) product name the current prefills were made for. */
  prefilledFor: string
}

const key = (category: string) => category.toLocaleLowerCase()
const money = (minor: number) => formatAmount(minor, currency)

/** Amount text per category, keyed case-insensitively. Kept for removed tags so re-adding restores it. */
/** Total and count of products per category, keyed case-insensitively. */
function productTotals(lines: ProductLine[]): Map<string, { amount: number; count: number }> {
  const totals = new Map<string, { amount: number; count: number }>()
  for (const line of lines) {
    if (!line.category) continue
    const entry = totals.get(key(line.category)) ?? { amount: 0, count: 0 }
    totals.set(key(line.category), { amount: entry.amount + line.amount, count: entry.count + 1 })
  }
  return totals
}

/**
 * Amount text typed per category, keyed case-insensitively; blank means "use
 * the category's products". Kept for removed tags so re-adding restores it.
 * A saved amount equal to its products' total loads blank, so it keeps following them.
 */
const originalProductTotals = productTotals(original?.products ?? [])
const categoryAmountText = reactive<Record<string, string>>(
  Object.fromEntries(
    (original?.categoryAmounts ?? [])
      .filter((a) => originalProductTotals.get(key(a.category))?.amount !== a.amount)
      .map((a) => [key(a.category), amountToInput(a.amount, currency)]),
  ),
)

let nextRowId = 0
const productRow = (product?: ProductLine): ProductRow => ({
  id: nextRowId++,
  name: product?.name ?? '',
  amountText: product ? amountToInput(priceInput(product), currency) : '',
  quantityText: product?.quantity ? String(product.quantity.value) : '',
  unit: product?.quantity?.unit ?? DEFAULT_QUANTITY_UNIT,
  category: product?.category ?? '',
  autoPrice: !product,
  autoQuantity: false,
  autoCategory: false,
  prefilledFor: key(product?.name.trim() ?? ''),
})

/**
 * The price to prefill for a row, from the product's price history. When the
 * last purchase was the same quantity at that price, its exact amount is used,
 * avoiding a cent of drift from the rounded price per kg / litre.
 */
function suggestedPrice(row: ProductRow, last: ProductLine | undefined): number | null {
  const record = store.latestPrice(row.name, {
    currency,
    shop: shop.value,
    basis: PRICE_BASIS[row.unit],
  })
  if (!record) return null
  const value = parseQuantity(row.quantityText, row.unit)
  if (
    row.unit !== 'pcs' &&
    last?.quantity?.unit === row.unit &&
    last.quantity.value === value &&
    unitPriceOf(last).amount === record.amount
  ) {
    return last.amount
  }
  return priceFromRecord(record, row.unit, value)
}

/**
 * Fill a row from the last purchase of the same product: quantity, unit and
 * category when they are blank, and the price for as long as the user has
 * not typed one. Prefilled values are undone if the name changes.
 */
function prefill(row: ProductRow) {
  const name = key(row.name.trim())
  const last = store.lastPurchase(row.name, { currency, shop: shop.value })
  if (row.prefilledFor !== name) {
    row.prefilledFor = name
    if (row.autoQuantity) {
      row.quantityText = ''
      row.unit = DEFAULT_QUANTITY_UNIT
      row.autoQuantity = false
    }
    if (row.autoCategory) {
      row.category = ''
      row.autoCategory = false
    }
    if (last?.quantity && !row.quantityText.trim()) {
      row.quantityText = String(last.quantity.value)
      row.unit = last.quantity.unit
      row.autoQuantity = true
    }
    const category = categories.value.find((c) => key(c) === key(last?.category ?? ''))
    if (category && !rowCategory(row)) {
      row.category = category
      row.autoCategory = true
    }
  }
  if (row.autoPrice) {
    const price = suggestedPrice(row, last)
    const text = price === null ? '' : amountToInput(price, currency)
    if (row.amountText !== text) row.amountText = text
  }
}

const productRows = ref<ProductRow[]>(
  original?.products.length ? original.products.map(productRow) : [productRow()],
)

// Re-run when names, quantities, the shop or the loaded history change.
watchEffect(() => {
  for (const row of productRows.value) prefill(row)
})

const breakdownOpen = ref(
  !!original && (original.categoryAmounts.length > 0 || original.products.length > 0),
)
const tab = ref<Tab>(
  original && !original.categoryAmounts.length && original.products.length
    ? 'products'
    : 'categories',
)

const breakdownId = useId()
const tabId = (t: Tab) => `${breakdownId}-tab-${t}`
const panelId = (t: Tab) => `${breakdownId}-panel-${t}`
const tabs: { id: Tab; label: string; icon: string }[] = [
  { id: 'categories', label: 'By category', icon: 'label' },
  { id: 'products', label: 'Products', icon: 'shopping_basket' },
]

const tabButtons = ref<HTMLButtonElement[]>([])
const categoriesPanel = ref<HTMLElement>()
const productsPanel = ref<HTMLElement>()
const panels = { categories: categoriesPanel, products: productsPanel }

function selectTab(next: Tab, focus = false) {
  tab.value = next
  if (focus) nextTick(() => tabButtons.value[tabs.findIndex((t) => t.id === next)]?.focus())
}

function onTabKeydown(event: KeyboardEvent) {
  const index = tabs.findIndex((t) => t.id === tab.value)
  const target =
    event.key === 'ArrowRight'
      ? tabs[(index + 1) % tabs.length]
      : event.key === 'ArrowLeft'
        ? tabs[(index - 1 + tabs.length) % tabs.length]
        : event.key === 'Home'
          ? tabs[0]
          : event.key === 'End'
            ? tabs[tabs.length - 1]
            : undefined
  if (!target) return
  event.preventDefault()
  selectTab(target.id, true)
}

async function addProduct() {
  productRows.value.push(productRow())
  await nextTick()
  const inputs = productsPanel.value?.querySelectorAll<HTMLInputElement>('input[role="combobox"]')
  inputs?.[inputs.length - 1]?.focus()
}

/** The row's category if the expense still has it (tags can be removed after choosing). */
function rowCategory(row: ProductRow): string | undefined {
  return categories.value.find((c) => key(c) === key(row.category))
}

/** Label and helper text for a row's price field, which means per item when counting items. */
function priceLabel(row: ProductRow): string {
  return row.unit === 'pcs' ? 'Price per item' : 'Price'
}

function priceHint(row: ProductRow): string | undefined {
  const price = parseAmount(row.amountText, currency)
  const value = parseQuantity(row.quantityText, row.unit)
  const source = row.autoPrice && price !== null ? 'From your last purchase' : undefined
  if (price === null || value === null) return source
  const { amount, unitPrice } = priceFields(price, { value, unit: row.unit })
  const detail =
    row.unit === 'pcs'
      ? `${money(amount)} for ${formatQuantity({ value, unit: row.unit })}`
      : formatUnitPrice(unitPrice!, row.unit, currency)
  return source ? `${source} · ${detail}` : detail
}

/* User edits take a field out of prefilling. */
function setCategory(row: ProductRow, category: string) {
  row.category = category
  row.autoCategory = false
}

function setQuantity(row: ProductRow, text: string) {
  row.quantityText = text
  row.autoQuantity = false
}

function setUnit(row: ProductRow, unit: QuantityUnit) {
  row.unit = unit
  row.autoQuantity = false
}

function setPrice(row: ProductRow, text: string) {
  row.amountText = text
  row.autoPrice = false
}

function removeProduct(id: number) {
  productRows.value = productRows.value.filter((r) => r.id !== id)
}

/* Parsing and validation */

const submitted = ref(false)
const saving = ref(false)
const saveError = ref<string | null>(null)

const amount = computed(() => parseAmount(amountText.value, currency))

/** What the products assigned to each category add up to. */
const productTotalsByCategory = computed(() => productTotals(products.value))

/** A typed amount wins; a blank one falls back to the category's products. */
const categoryAmounts = computed<CategoryAmount[]>(() =>
  categories.value.flatMap((category) => {
    const typed = parseAmount(categoryAmountText[key(category)] ?? '', currency)
    const fromProducts = productTotalsByCategory.value.get(key(category))
    const amount = typed ?? fromProducts?.amount ?? null
    return amount === null ? [] : [{ category, amount }]
  }),
)

function categoryPlaceholder(category: string): string | undefined {
  const fromProducts = productTotalsByCategory.value.get(key(category))
  return fromProducts ? amountToInput(fromProducts.amount, currency) : undefined
}

function categoryHint(category: string): string | undefined {
  const fromProducts = productTotalsByCategory.value.get(key(category))
  if (!fromProducts) return undefined
  const products = `${money(fromProducts.amount)} from ${fromProducts.count} ${fromProducts.count === 1 ? 'product' : 'products'}`
  return categoryAmountText[key(category)]?.trim() ? `Includes ${products}` : products
}

const products = computed<ProductLine[]>(() =>
  productRows.value.flatMap((row) => {
    const price = parseAmount(row.amountText, currency)
    if (!row.name.trim() || price === null) return []
    const value = parseQuantity(row.quantityText, row.unit)
    const quantity = value === null ? undefined : { value, unit: row.unit }
    const category = rowCategory(row)
    const line: ProductLine = {
      name: row.name.trim(),
      ...priceFields(price, quantity),
      ...(quantity ? { quantity } : {}),
      ...(category ? { category } : {}),
    }
    return [line]
  }),
)

const sum = (lines: { amount: number }[]) => lines.reduce((total, line) => total + line.amount, 0)
const categorySum = computed(() => sum(categoryAmounts.value))
const productSum = computed(() => sum(products.value))

function optionalAmountError(text: string): string | undefined {
  return text.trim() && parseAmount(text, currency) === null
    ? 'Enter a valid amount, e.g. 2.50'
    : undefined
}

function overTotalError(assigned: number, what: string): string | undefined {
  return amount.value !== null && assigned > amount.value
    ? `${what} add up to ${money(assigned)}, more than the total of ${money(amount.value)}`
    : undefined
}

interface FieldErrors {
  shop?: string
  categories?: string
  amount?: string
}

const errors = computed<FieldErrors>(() => ({
  shop: shop.value.trim() ? undefined : 'Enter the shop name',
  categories: categories.value.length ? undefined : 'Add at least one category',
  amount: !amountText.value.trim()
    ? 'Enter the amount'
    : amount.value === null
      ? 'Enter a valid amount, e.g. 12.50'
      : amount.value === 0
        ? 'The amount must be more than zero'
        : undefined,
}))

const categoryErrors = computed(() => {
  const result: Record<string, string> = {}
  for (const category of categories.value) {
    const text = categoryAmountText[key(category)] ?? ''
    const typed = parseAmount(text, currency)
    const fromProducts = productTotalsByCategory.value.get(key(category))?.amount ?? 0
    const error =
      optionalAmountError(text) ??
      (typed !== null && typed < fromProducts
        ? `Must be at least ${money(fromProducts)}, the total of its products`
        : undefined)
    if (error) result[key(category)] = error
  }
  return result
})

const productErrors = computed(() => {
  const result: Record<number, { name?: string; amount?: string; quantity?: string }> = {}
  for (const row of productRows.value) {
    const hasName = !!row.name.trim()
    const hasAmount = !!row.amountText.trim()
    const hasQuantity = !!row.quantityText.trim()
    if (!hasName && !hasAmount && !hasQuantity) continue // blank rows are ignored
    const error = {
      name: hasName ? undefined : 'Enter the product',
      amount: hasAmount ? optionalAmountError(row.amountText) : 'Enter the price',
      quantity:
        hasQuantity && parseQuantity(row.quantityText, row.unit) === null
          ? row.unit === 'pcs'
            ? 'Enter a whole number of items'
            : 'Enter a quantity, e.g. 500'
          : undefined,
    }
    if (error.name || error.amount || error.quantity) result[row.id] = error
  }
  return result
})

const categoryTotalError = computed(() => overTotalError(categorySum.value, 'Category amounts'))
const productTotalError = computed(() => overTotalError(productSum.value, 'Product prices'))

const categoriesTabValid = computed(
  () => !Object.keys(categoryErrors.value).length && !categoryTotalError.value,
)
const productsTabValid = computed(
  () => !Object.keys(productErrors.value).length && !productTotalError.value,
)

/** Errors are only shown once the user has tried to save. */
const shown = computed<FieldErrors>(() => (submitted.value ? errors.value : {}))
const isValid = computed(
  () =>
    Object.values(errors.value).every((e) => e === undefined) &&
    categoriesTabValid.value &&
    productsTabValid.value,
)

/** "€12.00 of €20.00 assigned · €8.00 left", for a tab's summary line. */
function summary(assigned: number): string {
  if (amount.value === null || amount.value === 0) return `${money(assigned)} assigned`
  const left = amount.value - assigned
  const rest = left >= 0 ? `${money(left)} left` : `${money(-left)} over`
  return `${money(assigned)} of ${money(amount.value)} assigned · ${rest}`
}

async function submit() {
  submitted.value = true
  saveError.value = null
  if (!isValid.value || amount.value === null) {
    const mainValid = Object.values(errors.value).every((e) => e === undefined)
    if (mainValid) {
      breakdownOpen.value = true
      tab.value = categoriesTabValid.value ? 'products' : 'categories'
    }
    await nextTick()
    const target =
      form.value?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? panels[tab.value].value
    target?.focus()
    return
  }

  saving.value = true
  try {
    const { date, time } = splitLocalDateTime(timestamp.value ?? toLocalDateTime(new Date()))
    const fields = {
      amount: amount.value,
      shop: shop.value.trim(),
      categories: categories.value,
      categoryAmounts: categoryAmounts.value,
      products: products.value,
      date,
      time,
      ...(paymentMethod.value ? { paymentMethod: paymentMethod.value } : {}),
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

    <TagInput
      v-model="categories"
      label="Categories"
      icon="category"
      suggestion-icon="label"
      placeholder="e.g. Groceries, Household"
      :suggestions="store.categories"
      :error="shown.categories"
    />

    <AmountInput
      v-model="amountText"
      label="Total amount"
      :currency="currency"
      :error="shown.amount"
    />

    <div class="field">
      <label :for="paymentMethodId" class="field-label">Paid with</label>
      <div class="field-control">
        <MaterialIcon name="payments" class="field-leading" />
        <select :id="paymentMethodId" v-model="paymentMethod">
          <option v-if="!paymentMethod" value="" disabled>Not recorded</option>
          <option v-for="method in PAYMENT_METHODS" :key="method.value" :value="method.value">
            {{ method.label }}
          </option>
        </select>
      </div>
    </div>

    <section class="breakdown" :class="{ open: breakdownOpen }">
      <button
        type="button"
        class="breakdown-toggle"
        :aria-expanded="breakdownOpen"
        :aria-controls="`${breakdownId}-content`"
        @click="breakdownOpen = !breakdownOpen"
      >
        <MaterialIcon name="receipt" />
        <span class="breakdown-title">
          Breakdown
          <span class="breakdown-hint">Optional · split by category or list products</span>
        </span>
        <MaterialIcon name="expand_more" class="chevron" />
      </button>

      <div v-show="breakdownOpen" :id="`${breakdownId}-content`" class="breakdown-content">
        <div class="tabs" role="tablist" aria-label="Breakdown" @keydown="onTabKeydown">
          <button
            v-for="t in tabs"
            :id="tabId(t.id)"
            ref="tabButtons"
            :key="t.id"
            type="button"
            role="tab"
            class="tab"
            :class="{
              invalid:
                submitted && !(t.id === 'categories' ? categoriesTabValid : productsTabValid),
            }"
            :aria-selected="tab === t.id"
            :aria-controls="panelId(t.id)"
            :tabindex="tab === t.id ? 0 : -1"
            @click="selectTab(t.id)"
          >
            <MaterialIcon :name="t.icon" />
            {{ t.label }}
          </button>
        </div>

        <div
          v-show="tab === 'categories'"
          :id="panelId('categories')"
          ref="categoriesPanel"
          role="tabpanel"
          class="panel"
          :aria-labelledby="tabId('categories')"
          tabindex="0"
        >
          <p v-if="!categories.length" class="panel-empty">
            Add categories above to split the total between them.
          </p>
          <template v-else>
            <AmountInput
              v-for="category in categories"
              :key="key(category)"
              :model-value="categoryAmountText[key(category)] ?? ''"
              icon="label"
              :label="category"
              :currency="currency"
              :placeholder="categoryPlaceholder(category)"
              :hint="categoryHint(category)"
              :error="submitted ? categoryErrors[key(category)] : undefined"
              @update:model-value="categoryAmountText[key(category)] = $event"
            />
            <p
              class="panel-summary"
              :class="{ over: !!categoryTotalError }"
              :role="submitted && categoryTotalError ? 'alert' : undefined"
            >
              {{ submitted && categoryTotalError ? categoryTotalError : summary(categorySum) }}
            </p>
          </template>
        </div>

        <div
          v-show="tab === 'products'"
          :id="panelId('products')"
          ref="productsPanel"
          role="tabpanel"
          class="panel"
          :aria-labelledby="tabId('products')"
          tabindex="0"
        >
          <div v-for="row in productRows" :key="row.id" class="product-row">
            <AutocompleteInput
              v-model="row.name"
              class="product-name"
              label="Product"
              icon="shopping_basket"
              placeholder="e.g. Milk"
              :suggestions="store.products"
              :error="submitted ? productErrors[row.id]?.name : undefined"
            />
            <div class="field product-category">
              <label :for="`${breakdownId}-category-${row.id}`" class="field-label">Category</label>
              <div class="field-control">
                <MaterialIcon name="label" class="field-leading" />
                <select
                  :id="`${breakdownId}-category-${row.id}`"
                  :value="rowCategory(row) ?? ''"
                  :disabled="!categories.length"
                  @change="setCategory(row, ($event.target as HTMLSelectElement).value)"
                >
                  <option value="">
                    {{ categories.length ? 'None' : 'Add categories above' }}
                  </option>
                  <option v-for="category in categories" :key="key(category)" :value="category">
                    {{ category }}
                  </option>
                </select>
              </div>
            </div>
            <QuantityInput
              :model-value="row.quantityText"
              :unit="row.unit"
              @update:model-value="setQuantity(row, $event)"
              @update:unit="setUnit(row, $event)"
              class="product-quantity"
              :error="submitted ? productErrors[row.id]?.quantity : undefined"
            />
            <AmountInput
              :model-value="row.amountText"
              class="product-price"
              :label="priceLabel(row)"
              :hint="priceHint(row)"
              :currency="currency"
              :error="submitted ? productErrors[row.id]?.amount : undefined"
              @update:model-value="setPrice(row, $event)"
            />
            <button
              type="button"
              class="icon-button remove-product"
              :aria-label="`Remove ${row.name.trim() || 'product'}`"
              title="Remove"
              @click="removeProduct(row.id)"
            >
              <MaterialIcon name="delete" />
            </button>
          </div>
          <button type="button" class="button button-text add-product" @click="addProduct">
            <MaterialIcon name="add" />
            Add product
          </button>
          <p
            class="panel-summary"
            :class="{ over: !!productTotalError }"
            :role="submitted && productTotalError ? 'alert' : undefined"
          >
            {{ submitted && productTotalError ? productTotalError : summary(productSum) }}
          </p>
        </div>
      </div>
    </section>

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

.breakdown {
  border: 1px solid var(--outline-variant);
  border-radius: var(--radius-lg);
  background: var(--surface-raised);
  overflow: hidden;
}

.breakdown-toggle {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.875rem 1rem;
  border: none;
  background: none;
  text-align: left;
  cursor: pointer;
}

.breakdown-toggle:hover {
  background: color-mix(in srgb, var(--on-surface) 5%, transparent);
}

.breakdown-toggle > .material-symbols-outlined {
  color: var(--on-surface-variant);
}

.breakdown-title {
  display: flex;
  flex-direction: column;
  flex: 1;
  font-weight: 500;
}

.breakdown-hint {
  font-size: 0.8125rem;
  font-weight: 400;
  color: var(--on-surface-variant);
}

.chevron {
  transition: transform 0.2s ease;
}

.open .chevron {
  transform: rotate(180deg);
}

.breakdown-content {
  border-top: 1px solid var(--outline-variant);
}

.tabs {
  display: flex;
  border-bottom: 1px solid var(--outline-variant);
}

.tab {
  display: inline-flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 3rem;
  border: none;
  border-bottom: 3px solid transparent;
  background: none;
  color: var(--on-surface-variant);
  font-weight: 500;
  cursor: pointer;
}

.tab .material-symbols-outlined {
  font-size: 1.25rem;
}

.tab:hover {
  background: color-mix(in srgb, var(--on-surface) 5%, transparent);
}

.tab[aria-selected='true'] {
  border-bottom-color: var(--primary);
  color: var(--primary);
}

.tab.invalid {
  color: var(--error);
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
}

.panel:focus-visible {
  outline-offset: -2px;
}

.panel-empty,
.panel-summary {
  margin: 0;
  font-size: 0.875rem;
  color: var(--on-surface-variant);
}

.panel-summary {
  font-variant-numeric: tabular-nums;
}

.panel-summary.over {
  color: var(--error);
}

.product-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  grid-template-areas:
    'name category remove'
    'quantity price .';
  align-items: start;
  gap: 0.5rem;
}

.product-row + .product-row {
  padding-top: 1rem;
  border-top: 1px solid var(--outline-variant);
}

.product-name {
  grid-area: name;
}

.product-category {
  grid-area: category;
}

.product-quantity {
  grid-area: quantity;
}

.product-price {
  grid-area: price;
}

.remove-product {
  grid-area: remove;
  /* line up with the inputs, below their labels */
  margin-top: 2.1875rem;
}

.remove-product:hover {
  color: var(--error);
}

.add-product {
  align-self: flex-start;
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

@media (prefers-reduced-motion: reduce) {
  .chevron {
    transition: none;
  }
}
</style>
