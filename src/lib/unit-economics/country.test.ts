import { describe, expect, it } from 'vitest'
import { isPanettiNorway, shopCountry } from './country'

describe('shopCountry', () => {
  it('reads Norway from the shop name, which is how the stores are named', () => {
    expect(shopCountry({ name: 'Panetti Norway', currency: 'NOK' })).toBe('NO')
    expect(shopCountry({ name: 'Mazzetti.no', currency: 'NOK' })).toBe('NO')
  })

  it('reads the other Nordic markets and Germany from the name', () => {
    expect(shopCountry({ name: 'Panetti Sweden', currency: 'SEK' })).toBe('SE')
    expect(shopCountry({ name: 'Panetti Denmark', currency: 'DKK' })).toBe('DK')
    expect(shopCountry({ name: 'Panetti Finland', currency: 'EUR' })).toBe('FI')
    expect(shopCountry({ name: 'Panetti Germany', currency: 'EUR' })).toBe('DE')
  })

  it('falls back to currency when the name says nothing, except EUR', () => {
    expect(shopCountry({ name: 'Warehouse outlet', currency: 'NOK' })).toBe('NO')
    expect(shopCountry({ name: 'Warehouse outlet', currency: 'EUR' })).toBeNull()
  })

  it('recognises Panetti Norway under the names the shops actually use', () => {
    expect(isPanettiNorway('Panetti Norway')).toBe(true)
    expect(isPanettiNorway('Panetti NO')).toBe(true)
    expect(isPanettiNorway('Panetti.no')).toBe(true)
    expect(isPanettiNorway('Mazzetti.no')).toBe(false)
  })
})
