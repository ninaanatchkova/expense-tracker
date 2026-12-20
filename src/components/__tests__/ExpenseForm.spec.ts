import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryStorage, setExpenseStorage } from '@/storage'
import type { ExpenseStorage } from '@/storage'
import { useExpensesStore } from '@/stores/expenses'
import ExpenseForm from '../ExpenseForm.vue'

describe('ExpenseForm', () => {
  let storage: ExpenseStorage

  beforeEach(() => {
    setActivePinia(createPinia())
    storage = createMemoryStorage()
    setExpenseStorage(storage)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 20, 14, 5))
  })
  afterEach(() => vi.useRealTimers())

  type Wrapper = ReturnType<typeof mount>

  /** Shop, categories and total amount inputs, in that order. */
  const mainInputs = (wrapper: Wrapper) => wrapper.findAll('input[type="text"]').slice(0, 3)

  const addCategory = async (wrapper: Wrapper, category: string) => {
    const input = mainInputs(wrapper)[1]!
    await input.setValue(category)
    await input.trigger('keydown', { key: 'Enter' })
  }

  const chips = (wrapper: Wrapper) => wrapper.findAll('.chip-text').map((c) => c.text())

  const fill = async (wrapper: Wrapper, shop: string, category: string, amount: string) => {
    const [shopInput, , amountInput] = mainInputs(wrapper)
    await shopInput!.setValue(shop)
    await addCategory(wrapper, category)
    await amountInput!.setValue(amount)
  }

  const openBreakdown = (wrapper: Wrapper) =>
    wrapper.get('[aria-expanded][aria-controls$="-content"]').trigger('click')
  const tab = (wrapper: Wrapper, name: string) =>
    wrapper.findAll('[role="tab"]').find((t) => t.text().includes(name))!
  const panel = (wrapper: Wrapper, name: string) =>
    wrapper.get(`#${CSS.escape(tab(wrapper, name).attributes('aria-controls')!)}`)

  it('shows errors only after trying to save, and saves nothing', async () => {
    const wrapper = mount(ExpenseForm)
    expect(wrapper.findAll('.field-error')).toHaveLength(0)

    await wrapper.get('form').trigger('submit')
    expect(wrapper.findAll('.field-error').map((e) => e.text())).toEqual([
      'error Enter the shop name',
      'error Add at least one category',
      'error Enter the amount',
    ])

    await fill(wrapper, 'Lidl', 'Groceries', '12.345')
    expect(wrapper.get('.field-error').text()).toContain('valid amount')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(await storage.list()).toEqual([])
    expect(wrapper.emitted('saved')).toBeUndefined()
  })

  it('saves at the current time by default', async () => {
    const wrapper = mount(ExpenseForm)
    await fill(wrapper, '  Lidl ', 'Groceries', '23,40')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const [saved] = await storage.list()
    expect(saved).toMatchObject({
      shop: 'Lidl',
      categories: ['Groceries'],
      categoryAmounts: [],
      products: [],
      amount: 2340,
      currency: 'EUR',
      date: '2026-12-20',
      time: '14:05',
    })
    expect(wrapper.emitted('saved')?.[0]).toEqual([saved])
  })

  it('saves at a chosen time', async () => {
    const wrapper = mount(ExpenseForm)
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('Change'))!
      .trigger('click')
    await wrapper.get('input[type="datetime-local"]').setValue('2026-12-18T09:30')
    await fill(wrapper, 'Billa', 'Groceries', '5')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(await storage.list()).toMatchObject([{ date: '2026-12-18', time: '09:30', amount: 500 }])
  })

  it('suggests shops and categories from past expenses', async () => {
    const store = useExpensesStore()
    await store.add({
      amount: 1,
      currency: 'EUR',
      shop: 'Kaufland',
      categories: ['Household'],
      date: '2026-12-01',
    })
    const wrapper = mount(ExpenseForm, { attachTo: document.body })
    const [shopInput, categoryInput] = wrapper.findAll('input[role="combobox"]')
    const suggestionsFor = (input: typeof shopInput) =>
      wrapper
        .get(`#${CSS.escape(input!.attributes('aria-controls')!)}`)
        .findAll('.suggestion-text')
        .map((o) => o.text())
    await shopInput!.trigger('focus')
    expect(shopInput!.attributes('aria-expanded')).toBe('true')
    expect(suggestionsFor(shopInput)).toEqual(['Kaufland'])
    await shopInput!.trigger('blur')
    await categoryInput!.trigger('focus')
    expect(suggestionsFor(categoryInput)).toEqual(['Household'])

    // Picking a suggestion adds it as a tag, and it is no longer suggested.
    await wrapper
      .get(`#${CSS.escape(categoryInput!.attributes('aria-controls')!)} [role="option"]`)
      .trigger('click')
    expect(chips(wrapper)).toEqual(['Household'])
    expect((categoryInput!.element as HTMLInputElement).value).toBe('')
    expect(categoryInput!.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('edits an existing expense, keeping its currency', async () => {
    const store = useExpensesStore()
    const original = await store.add({
      amount: 2340,
      currency: 'USD',
      shop: 'Lidl',
      categories: ['Groceries'],
      date: '2026-12-18',
      time: '09:30',
    })
    const wrapper = mount(ExpenseForm, { props: { expense: original } })

    const [shopInput, , amountInput] = mainInputs(wrapper)
    expect((shopInput!.element as HTMLInputElement).value).toBe('Lidl')
    expect(chips(wrapper)).toEqual(['Groceries'])
    expect((amountInput!.element as HTMLInputElement).value).toBe('23.40')
    expect(wrapper.get('time').attributes('datetime')).toBe('2026-12-18T09:30')
    expect(wrapper.get('button[type="submit"]').text()).toContain('Save changes')

    await shopInput!.setValue('Billa')
    await amountInput!.setValue('25')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const all = await storage.list()
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({
      id: original.id,
      shop: 'Billa',
      amount: 2500,
      currency: 'USD',
      date: '2026-12-18',
      time: '09:30',
      createdAt: original.createdAt,
    })
    expect(wrapper.emitted('saved')?.[0]).toEqual([all[0]])
  })

  it('edits categories as tags', async () => {
    const wrapper = mount(ExpenseForm)
    const input = mainInputs(wrapper)[1]!

    await addCategory(wrapper, 'Groceries')
    await input.setValue('Household, Pets,')
    await addCategory(wrapper, 'groceries') // duplicate, ignored
    expect(chips(wrapper)).toEqual(['Groceries', 'Household', 'Pets'])

    await input.trigger('keydown', { key: 'Backspace' })
    expect(chips(wrapper)).toEqual(['Groceries', 'Household'])

    await wrapper.get('[aria-label="Remove Groceries"]').trigger('click')
    expect(chips(wrapper)).toEqual(['Household'])

    // Leaving the field commits what was typed.
    await input.setValue('Garden')
    await input.trigger('focusout')
    expect(chips(wrapper)).toEqual(['Household', 'Garden'])
  })

  it('keeps the breakdown collapsed until asked for', async () => {
    const wrapper = mount(ExpenseForm, { attachTo: document.body })
    const toggle = wrapper.get('[aria-expanded][aria-controls$="-content"]')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[role="tablist"]').isVisible()).toBe(false)

    await openBreakdown(wrapper)
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(tab(wrapper, 'By category').attributes('aria-selected')).toBe('true')
    expect(panel(wrapper, 'By category').text()).toContain('Add categories above')

    await tab(wrapper, 'By category').trigger('keydown', { key: 'ArrowRight' })
    expect(tab(wrapper, 'Products').attributes('aria-selected')).toBe('true')
    expect(panel(wrapper, 'Products').isVisible()).toBe(true)
    expect(panel(wrapper, 'By category').isVisible()).toBe(false)
    wrapper.unmount()
  })

  it('saves amounts per category and products with their prices', async () => {
    const store = useExpensesStore()
    await store.add({
      amount: 100,
      currency: 'EUR',
      categories: ['x'],
      products: [{ name: 'Oat milk', amount: 100 }],
      date: '2026-12-01',
    })
    const wrapper = mount(ExpenseForm, { attachTo: document.body })
    await fill(wrapper, 'Lidl', 'Groceries', '20')
    await addCategory(wrapper, 'Household')
    await openBreakdown(wrapper)

    const categoryPanel = panel(wrapper, 'By category')
    expect(categoryPanel.findAll('label').map((l) => l.text())).toEqual(['Groceries', 'Household'])
    await categoryPanel.findAll('input')[0]!.setValue('12.50')
    expect(categoryPanel.get('.panel-summary').text()).toBe(
      '€12.50 of €20.00 assigned · €7.50 left',
    )

    await tab(wrapper, 'Products').trigger('click')
    const productPanel = panel(wrapper, 'Products')
    const [name, quantity, price] = productPanel.findAll('input')
    await name!.setValue('oat')
    await name!.trigger('focus')
    expect(productPanel.findAll('.suggestion-text').map((o) => o.text())).toEqual(['Oat milk'])
    await productPanel.get('[role="option"]').trigger('click')
    await price!.setValue('2.49')
    await quantity!.setValue('1,5')
    await productPanel.get('select[aria-label="Quantity unit"]').setValue('ml')

    await productPanel
      .findAll('button')
      .find((b) => b.text().includes('Add product'))!
      .trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(productPanel.findAll('input[role="combobox"]')[1]!.element)
    // The new row is left blank, so it is ignored.

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const [saved] = await storage.list()
    expect(saved).toMatchObject({
      categories: ['Groceries', 'Household'],
      categoryAmounts: [{ category: 'Groceries', amount: 1250 }],
      products: [
        { name: 'Oat milk', amount: 249, quantity: { value: 1.5, unit: 'ml' }, unitPrice: 166000 },
      ],
    })
    wrapper.unmount()
  })

  it('blocks saving a breakdown that is incomplete or exceeds the total, showing where', async () => {
    const wrapper = mount(ExpenseForm, { attachTo: document.body })
    await fill(wrapper, 'Lidl', 'Groceries', '10')
    await openBreakdown(wrapper)
    await tab(wrapper, 'Products').trigger('click')
    const productPanel = panel(wrapper, 'Products')
    await productPanel.findAll('input')[0]!.setValue('Cheese')
    await openBreakdown(wrapper) // collapse again
    await tab(wrapper, 'By category').trigger('click')

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(await storage.list()).toEqual([])
    // The breakdown reopens on the tab with the problem, focusing it.
    expect(tab(wrapper, 'Products').attributes('aria-selected')).toBe('true')
    expect(productPanel.isVisible()).toBe(true)
    expect(productPanel.get('.field-error').text()).toContain('Enter the price')
    expect(document.activeElement).toBe(productPanel.findAll('input')[2]!.element)

    await productPanel.findAll('input')[2]!.setValue('15')
    expect(productPanel.get('[role="alert"]').text()).toBe(
      'Product prices add up to €15.00, more than the total of €10.00',
    )
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(await storage.list()).toEqual([])

    await productPanel.findAll('input')[2]!.setValue('9')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(await storage.list()).toMatchObject([{ products: [{ name: 'Cheese', amount: 900 }] }])
    wrapper.unmount()
  })

  it('opens the breakdown when editing an expense that has one', async () => {
    const store = useExpensesStore()
    const original = await store.add({
      amount: 1000,
      currency: 'EUR',
      shop: 'Lidl',
      categories: ['Groceries'],
      products: [
        {
          name: 'Bread',
          amount: 250,
          quantity: { value: 2, unit: 'pcs' },
          unitPrice: 125,
          category: 'Groceries',
        },
      ],
      date: '2026-12-18',
    })
    const wrapper = mount(ExpenseForm, { props: { expense: original }, attachTo: document.body })
    expect(tab(wrapper, 'Products').attributes('aria-selected')).toBe('true')
    const [name, quantity, price] = panel(wrapper, 'Products').findAll('input')
    expect((name!.element as HTMLInputElement).value).toBe('Bread')
    expect((quantity!.element as HTMLInputElement).value).toBe('2')
    expect(
      (
        panel(wrapper, 'Products').get('select[aria-label="Quantity unit"]')
          .element as HTMLSelectElement
      ).value,
    ).toBe('pcs')
    expect((price!.element as HTMLInputElement).value).toBe('1.25') // per item
    expect(
      (panel(wrapper, 'Products').get('select:not([aria-label])').element as HTMLSelectElement)
        .value,
    ).toBe('Groceries')
    wrapper.unmount()
  })

  it('takes an optional quantity per product, in items, grams or millilitres', async () => {
    const wrapper = mount(ExpenseForm, { attachTo: document.body })
    await fill(wrapper, 'Lidl', 'Groceries', '10')
    await openBreakdown(wrapper)
    await tab(wrapper, 'Products').trigger('click')
    const productPanel = panel(wrapper, 'Products')
    const select = productPanel.get('select[aria-label="Quantity unit"]')
    expect(select.findAll('option').map((o) => o.text())).toEqual(['items', 'gr', 'ml'])
    expect((select.element as HTMLSelectElement).value).toBe('pcs')

    const [name, quantity, price] = productPanel.findAll('input')
    await name!.setValue('Eggs')
    await price!.setValue('3')
    await quantity!.setValue('2.5')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(await storage.list()).toEqual([])
    expect(productPanel.get('.field-error').text()).toContain('whole number of items')
    expect(document.activeElement).toBe(quantity!.element)

    await select.setValue('g')
    expect(productPanel.find('.field-error').exists()).toBe(false)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(await storage.list()).toMatchObject([
      {
        products: [
          { name: 'Eggs', amount: 300, quantity: { value: 2.5, unit: 'g' }, unitPrice: 120000 },
        ],
      },
    ])
    wrapper.unmount()
  })

  it('saves a product without a quantity', async () => {
    const wrapper = mount(ExpenseForm, { attachTo: document.body })
    await fill(wrapper, 'Lidl', 'Groceries', '10')
    await openBreakdown(wrapper)
    await tab(wrapper, 'Products').trigger('click')
    const [name, , price] = panel(wrapper, 'Products').findAll('input')
    await name!.setValue('Bread')
    await price!.setValue('2')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    const [saved] = await storage.list()
    expect(saved!.products).toEqual([{ name: 'Bread', amount: 200 }])
    wrapper.unmount()
  })

  describe('product prices', () => {
    const setUpProduct = async (quantity: string, unit: string, price: string) => {
      const wrapper = mount(ExpenseForm, { attachTo: document.body })
      await fill(wrapper, 'Lidl', 'Groceries', '20')
      await openBreakdown(wrapper)
      await tab(wrapper, 'Products').trigger('click')
      const productPanel = panel(wrapper, 'Products')
      const [name, quantityInput, priceInput] = productPanel.findAll('input')
      await name!.setValue('Thing')
      await productPanel.get('select[aria-label="Quantity unit"]').setValue(unit)
      await quantityInput!.setValue(quantity)
      await priceInput!.setValue(price)
      return { wrapper, productPanel }
    }
    const save = async (wrapper: Wrapper) => {
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      wrapper.unmount()
      return (await storage.list())[0]?.products
    }

    it('multiplies a per-item price by the number of items', async () => {
      const { wrapper, productPanel } = await setUpProduct('3', 'pcs', '1.20')
      expect(productPanel.findAll('label').map((l) => l.text())).toContain('Price per item')
      expect(productPanel.get('.field-hint').text()).toBe('€3.60 for 3 items')
      expect(productPanel.get('.panel-summary').text()).toContain('€3.60 of €20.00')
      expect(await save(wrapper)).toEqual([
        { name: 'Thing', amount: 360, unitPrice: 120, quantity: { value: 3, unit: 'pcs' } },
      ])
    })

    it('saves the price per kilogram for grams', async () => {
      const { wrapper, productPanel } = await setUpProduct('500', 'g', '1.99')
      expect(productPanel.findAll('label').map((l) => l.text())).toContain('Price')
      expect(productPanel.get('.field-hint').text()).toBe('€3.98 / kg')
      expect(await save(wrapper)).toEqual([
        { name: 'Thing', amount: 199, unitPrice: 398, quantity: { value: 500, unit: 'g' } },
      ])
    })

    it('saves the price per litre for millilitres', async () => {
      const { wrapper, productPanel } = await setUpProduct('1500', 'ml', '1.99')
      expect(productPanel.get('.field-hint').text()).toBe('€1.33 / l')
      expect(await save(wrapper)).toEqual([
        { name: 'Thing', amount: 199, unitPrice: 133, quantity: { value: 1500, unit: 'ml' } },
      ])
    })

    it('rejects items that add up to more than the total', async () => {
      const { wrapper, productPanel } = await setUpProduct('3', 'pcs', '8')
      expect(productPanel.get('.panel-summary').text()).toContain('€4.00 over')
      expect(await save(wrapper)).toBeUndefined()
    })
  })

  it('assigns each product to one of the expense categories', async () => {
    const wrapper = mount(ExpenseForm, { attachTo: document.body })
    await fill(wrapper, 'Lidl', 'Groceries', '20')
    await openBreakdown(wrapper)
    await tab(wrapper, 'Products').trigger('click')
    const productPanel = panel(wrapper, 'Products')
    const category = productPanel.get('select:not([aria-label])')
    const options = () => category.findAll('option').map((o) => o.text())

    expect(options()).toEqual(['None', 'Groceries'])
    await addCategory(wrapper, 'Household')
    expect(options()).toEqual(['None', 'Groceries', 'Household'])

    const [name, , price] = productPanel.findAll('input')
    await name!.setValue('Soap')
    await price!.setValue('3')
    await category.setValue('Household')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect((await storage.list())[0]!.products).toEqual([
      { name: 'Soap', amount: 300, category: 'Household' },
    ])
    wrapper.unmount()
  })

  it('clears a product category when that category is removed', async () => {
    const wrapper = mount(ExpenseForm, { attachTo: document.body })
    await fill(wrapper, 'Lidl', 'Groceries', '20')
    await openBreakdown(wrapper)
    await tab(wrapper, 'Products').trigger('click')
    const productPanel = panel(wrapper, 'Products')
    const category = productPanel.get('select:not([aria-label])')
    await category.setValue('Groceries')
    await wrapper.get('[aria-label="Remove Groceries"]').trigger('click')
    expect((category.element as HTMLSelectElement).value).toBe('')
    expect(category.attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  describe('category amounts from products', () => {
    /** A form with Groceries and Household, a €20 total, and the given products. */
    const setUp = async (products: [name: string, price: string, category: string][]) => {
      const wrapper = mount(ExpenseForm, { attachTo: document.body })
      await fill(wrapper, 'Lidl', 'Groceries', '20')
      await addCategory(wrapper, 'Household')
      await openBreakdown(wrapper)
      await tab(wrapper, 'Products').trigger('click')
      const productPanel = panel(wrapper, 'Products')
      for (const [index, [name, price, category]] of products.entries()) {
        if (index > 0) {
          await productPanel
            .findAll('button')
            .find((b) => b.text().includes('Add product'))!
            .trigger('click')
        }
        const row = productPanel.findAll('.product-row')[index]!
        const [nameInput, , priceInput] = row.findAll('input')
        await nameInput!.setValue(name)
        await priceInput!.setValue(price)
        await row.get('select:not([aria-label])').setValue(category)
      }
      await tab(wrapper, 'By category').trigger('click')
      const categoryPanel = panel(wrapper, 'By category')
      const field = (label: string) =>
        categoryPanel.findAll('.field').find((f) => f.get('label').text() === label)!
      return { wrapper, categoryPanel, field }
    }
    const save = async (wrapper: Wrapper) => {
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      wrapper.unmount()
      return (await storage.list())[0]?.categoryAmounts
    }

    it('fills a blank category amount from its products', async () => {
      const { wrapper, categoryPanel, field } = await setUp([
        ['Milk', '1.99', 'Groceries'],
        ['Bread', '2.50', 'Groceries'],
        ['Soap', '3', 'Household'],
      ])
      const groceries = field('Groceries')
      expect(groceries.get('input').attributes('placeholder')).toBe('4.49')
      expect(groceries.get('.field-hint').text()).toBe('€4.49 from 2 products')
      expect(field('Household').get('.field-hint').text()).toBe('€3.00 from 1 product')
      expect(categoryPanel.get('.panel-summary').text()).toBe(
        '€7.49 of €20.00 assigned · €12.51 left',
      )
      expect(await save(wrapper)).toEqual([
        { category: 'Groceries', amount: 449 },
        { category: 'Household', amount: 300 },
      ])
    })

    it('lets a typed amount override its products, but not go below them', async () => {
      const { wrapper, field } = await setUp([['Milk', '1.99', 'Groceries']])
      const input = field('Groceries').get('input')
      await input.setValue('15')
      expect(field('Groceries').get('.field-hint').text()).toBe('Includes €1.99 from 1 product')

      await input.setValue('1')
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      expect(await storage.list()).toEqual([])
      expect(field('Groceries').get('.field-error').text()).toContain(
        'Must be at least €1.99, the total of its products',
      )

      await input.setValue('15')
      expect(await save(wrapper)).toEqual([{ category: 'Groceries', amount: 1500 }])
    })

    it('keeps following the products when an expense is edited', async () => {
      const original = await useExpensesStore().add({
        amount: 2000,
        currency: 'EUR',
        shop: 'Lidl',
        categories: ['Groceries', 'Household'],
        categoryAmounts: [
          { category: 'Groceries', amount: 199 }, // = its products
          { category: 'Household', amount: 800 }, // typed
        ],
        products: [
          { name: 'Milk', amount: 199, category: 'Groceries' },
          { name: 'Soap', amount: 300, category: 'Household' },
        ],
        date: '2026-12-18',
      })
      const wrapper = mount(ExpenseForm, { props: { expense: original }, attachTo: document.body })
      await tab(wrapper, 'By category').trigger('click')
      const inputs = panel(wrapper, 'By category').findAll('input')
      expect((inputs[0]!.element as HTMLInputElement).value).toBe('')
      expect((inputs[1]!.element as HTMLInputElement).value).toBe('8.00')

      // Changing a product's price updates the category that follows it.
      await tab(wrapper, 'Products').trigger('click')
      await panel(wrapper, 'Products')
        .findAll('.product-row')[0]!
        .findAll('input')[2]!
        .setValue('2.49')
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      expect((await storage.list())[0]!.categoryAmounts).toEqual([
        { category: 'Groceries', amount: 249 },
        { category: 'Household', amount: 800 },
      ])
      wrapper.unmount()
    })
  })

  describe('prefilling from past purchases', () => {
    const history = async () => {
      const store = useExpensesStore()
      const base = { currency: 'EUR', categories: ['Groceries'], amount: 5000 }
      await store.add({
        ...base,
        shop: 'Billa',
        date: '2026-12-10',
        products: [
          { name: 'Ham', amount: 250, quantity: { value: 500, unit: 'g' }, unitPrice: 500 },
        ],
      })
      await store.add({
        ...base,
        shop: 'Lidl',
        date: '2026-12-01',
        products: [
          {
            name: 'Ham',
            amount: 199,
            quantity: { value: 500, unit: 'g' },
            unitPrice: 398,
            category: 'Groceries',
          },
          { name: 'Eggs', amount: 360, quantity: { value: 3, unit: 'pcs' }, unitPrice: 120 },
        ],
      })
      await store.add({
        ...base,
        currency: 'USD',
        shop: 'Lidl',
        date: '2026-12-15',
        products: [{ name: 'Eggs', amount: 999 }],
      })
    }

    const setUp = async (shopName = 'Lidl') => {
      await history()
      const wrapper = mount(ExpenseForm, { attachTo: document.body })
      await fill(wrapper, shopName, 'Groceries', '20')
      await openBreakdown(wrapper)
      await tab(wrapper, 'Products').trigger('click')
      const productPanel = panel(wrapper, 'Products')
      const [name, quantity, price] = productPanel.findAll('input')
      const value = (input: typeof name) => (input!.element as HTMLInputElement).value
      const select = (selector: string) =>
        (productPanel.get(selector).element as HTMLSelectElement).value
      return {
        wrapper,
        productPanel,
        name: name!,
        quantity: quantity!,
        price: price!,
        value,
        select,
      }
    }

    it('fills price, quantity, unit and category from the last purchase at the same shop', async () => {
      const { wrapper, productPanel, name, quantity, price, value, select } = await setUp()
      await name.setValue('ham')
      expect(value(quantity)).toBe('500')
      expect(select('select[aria-label="Quantity unit"]')).toBe('g')
      expect(select('select:not([aria-label])')).toBe('Groceries')
      expect(value(price)).toBe('1.99') // Lidl's price, not the newer one from Billa
      expect(productPanel.get('.field-hint').text()).toBe('From your last purchase · €3.98 / kg')

      // While untouched, the price follows the quantity using the price per kg.
      await quantity.setValue('250')
      expect(value(price)).toBe('1.00')
      wrapper.unmount()
    })

    it('uses another shop when the product was never bought at this one', async () => {
      const { wrapper, name, price, value } = await setUp('Kaufland')
      await name.setValue('Ham')
      expect(value(price)).toBe('2.50') // the most recent, at Billa
      wrapper.unmount()
    })

    it('fills the per-item price, ignoring purchases in other currencies', async () => {
      const { wrapper, productPanel, name, quantity, price, value } = await setUp()
      await name.setValue('Eggs')
      expect(value(price)).toBe('1.20')
      await quantity.setValue('6')
      expect(value(price)).toBe('1.20')
      expect(productPanel.get('.field-hint').text()).toBe(
        'From your last purchase · €7.20 for 6 items',
      )
      wrapper.unmount()
    })

    it('never overwrites what the user typed', async () => {
      const { wrapper, productPanel, name, quantity, price, value } = await setUp()
      await name.setValue('Ham')
      await price.setValue('2.20')
      await quantity.setValue('750')
      expect(value(price)).toBe('2.20')
      expect(productPanel.get('.field-hint').text()).toBe('€2.93 / kg')

      await name.setValue('Ham sliced') // not bought before
      expect(value(price)).toBe('2.20')
      expect(value(quantity)).toBe('750')
      wrapper.unmount()
    })

    it('undoes the prefill when the name changes to an unknown product', async () => {
      const { wrapper, name, quantity, price, value, select } = await setUp()
      await name.setValue('Ham')
      await name.setValue('Hammer')
      expect(value(price)).toBe('')
      expect(value(quantity)).toBe('')
      expect(select('select[aria-label="Quantity unit"]')).toBe('pcs')
      expect(select('select:not([aria-label])')).toBe('')
      wrapper.unmount()
    })

    it('leaves prices alone when editing an expense', async () => {
      await history()
      const store = useExpensesStore()
      const original = await store.add({
        amount: 1000,
        currency: 'EUR',
        shop: 'Lidl',
        categories: ['Groceries'],
        products: [{ name: 'Eggs', amount: 500 }],
        date: '2026-12-18',
      })
      const wrapper = mount(ExpenseForm, { props: { expense: original }, attachTo: document.body })
      const price = panel(wrapper, 'Products').findAll('input')[2]!
      expect((price.element as HTMLInputElement).value).toBe('5.00')
      wrapper.unmount()
    })
  })
})
