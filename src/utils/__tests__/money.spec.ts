import { describe, it, expect } from 'vitest'
import { amountToInput, formatAmount, parseAmount } from '../money'

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12,50', 1250],
    ['0.99', 99],
    ['.99', 99],
    ['12.', 1200],
    [' 1 234.56 ', 123456],
    ['0', 0],
  ])('parses %j as %i cents', (text, cents) => {
    expect(parseAmount(text, 'EUR')).toBe(cents)
  })

  it.each(['', '.', 'abc', '12.345', '-5', '1.2.3', '1,234.56'])('rejects %j', (text) => {
    expect(parseAmount(text, 'EUR')).toBeNull()
  })

  it('respects currencies without minor units', () => {
    expect(parseAmount('500', 'JPY')).toBe(500)
    expect(parseAmount('500.5', 'JPY')).toBeNull()
  })

  it('avoids floating-point rounding', () => {
    expect(parseAmount('0.29', 'EUR')).toBe(29) // 0.29 * 100 === 28.999999999999996
  })
})

describe('formatAmount', () => {
  it('formats minor units in the given currency', () => {
    expect(formatAmount(123456, 'EUR', 'en-IE')).toBe('€1,234.56')
    expect(formatAmount(500, 'JPY', 'en-US')).toBe('¥500')
  })
})

describe('amountToInput', () => {
  it.each([
    [123456, 'EUR', '1234.56'],
    [5, 'EUR', '0.05'],
    [2340, 'EUR', '23.40'],
    [500, 'JPY', '500'],
  ])('formats %i %s as %j and parses back', (minor, currency, text) => {
    expect(amountToInput(minor, currency)).toBe(text)
    expect(parseAmount(text, currency)).toBe(minor)
  })
})
