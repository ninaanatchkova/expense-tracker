import { test, expect } from '@playwright/test'

test('logs an expense and shows it on the dashboard', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Expenses')
  await expect(page.getByText('No expenses yet.')).toBeVisible()

  await page.getByRole('link', { name: 'Log expense' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Log expense')
  await expect(page.getByText('Current time')).toBeVisible()

  await page.getByRole('combobox', { name: 'Shop' }).fill('Lidl')
  await page.getByRole('combobox', { name: 'Category' }).fill('Groceries')
  await page.getByLabel('Total amount').fill('23.40')
  await page.getByRole('button', { name: 'Save expense' }).click()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Expenses')
  await expect(page.locator('.shop')).toHaveText(['Lidl'])

  // The shop now appears as a suggestion.
  await page.getByRole('link', { name: 'Log expense' }).click()
  await page.getByRole('combobox', { name: 'Shop' }).fill('li')
  await expect(page.getByRole('option', { name: /Lidl/ })).toBeVisible()
})

test('edits and deletes an expense, with undo', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Log expense' }).click()
  await page.getByRole('combobox', { name: 'Shop' }).fill('Billa')
  await page.getByRole('combobox', { name: 'Category' }).fill('Groceries')
  await page.getByLabel('Total amount').fill('10')
  await page.getByRole('button', { name: 'Save expense' }).click()

  await page.getByRole('link', { name: 'Edit Billa expense of €10.00' }).click()
  await expect(page.getByLabel('Total amount')).toHaveValue('10.00')
  await page.getByLabel('Total amount').fill('12.30')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.locator('.amount')).toHaveText(['€12.30'])

  await page.getByRole('button', { name: 'Delete Billa expense of €12.30' }).click()
  await expect(page.getByText('No expenses yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.shop')).toHaveText(['Billa'])
})
