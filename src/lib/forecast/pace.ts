/**
 * Daily-pace arithmetic for the Forecast page.
 *
 * Pure on purpose: the page, the API and the tests all have to agree on what
 * "expected MTD" and "projected month-end" mean, and a date bug in one of
 * those three would look like a sales problem.
 */

export const FORECAST_YEARS = [2026, 2027] as const
export const BRANDS = ['All', 'Panetti', 'Mazzetti'] as const
export const COUNTRIES = ['All', 'NO', 'SE', 'DK', 'FI', 'DE'] as const

export type BrandFilter = (typeof BRANDS)[number]
export type CountryFilter = (typeof COUNTRIES)[number]
export type MonthKind = 'past' | 'current' | 'future'

export function isBrandFilter(value: string | null | undefined): value is BrandFilter {
  return !!value && (BRANDS as readonly string[]).includes(value)
}

export function isCountryFilter(value: string | null | undefined): value is CountryFilter {
  return !!value && (COUNTRIES as readonly string[]).includes(value)
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** `today` is a UTC-midnight calendar day, as todayInZone returns. */
export function monthKind(year: number, month: number, today: Date): MonthKind {
  const y = today.getUTCFullYear()
  const m = today.getUTCMonth() + 1
  if (year < y || (year === y && month < m)) return 'past'
  if (year > y || (year === y && month > m)) return 'future'
  return 'current'
}

export function daysElapsed(year: number, month: number, today: Date): number {
  const kind = monthKind(year, month, today)
  if (kind === 'past') return daysInMonth(year, month)
  if (kind === 'future') return 0
  return today.getUTCDate()
}

/** Linear share of the month forecast that should already have sold. */
export function expectedMtd(monthForecast: number, elapsed: number, days: number): number {
  if (days <= 0 || elapsed <= 0) return 0
  if (elapsed >= days) return monthForecast
  return (monthForecast * elapsed) / days
}

/**
 * Run-rate projection. A finished month is its actual; a month that has not
 * started has nothing to project from.
 */
export function projectedMonthEnd(
  actualMtd: number,
  elapsed: number,
  days: number,
  kind: MonthKind,
): number {
  if (kind === 'future' || elapsed <= 0) return 0
  if (kind === 'past' || elapsed >= days) return actualMtd
  return (actualMtd / elapsed) * days
}

export function variance(actual: number, expected: number): { delta: number; pct: number | null } {
  const delta = actual - expected
  if (expected === 0) return { delta, pct: actual === 0 ? 0 : null }
  return { delta, pct: (delta / expected) * 100 }
}

/** Panetti or Mazzetti from a product or shop name; null when neither is named. */
export function brandOf(name: string): 'Panetti' | 'Mazzetti' | null {
  if (/mazzetti/i.test(name)) return 'Mazzetti'
  if (/panetti/i.test(name)) return 'Panetti'
  return null
}

export function matchesBrand(name: string, brand: BrandFilter): boolean {
  if (brand === 'All') return true
  return brandOf(name) === brand
}

/**
 * Split `total` across keys by weight, keeping the parts summing to `total`.
 *
 * Largest remainder, so 10 units across a 1:1:1 mix is 4+3+3 rather than
 * three rounded 3.333s that lose a unit.
 */
export function allocateByMix(total: number, mix: Map<string, number>): Map<string, number> {
  const keys = [...mix.keys()]
  const weight = keys.reduce((s, k) => s + (mix.get(k) ?? 0), 0)
  const out = new Map<string, number>()
  if (keys.length === 0 || weight <= 0 || total === 0) {
    for (const k of keys) out.set(k, 0)
    return out
  }
  const raw = keys.map((k) => {
    const exact = (total * (mix.get(k) ?? 0)) / weight
    return { k, floor: Math.floor(exact), frac: exact - Math.floor(exact) }
  })
  let left = Math.round(total) - raw.reduce((s, r) => s + r.floor, 0)
  raw.sort((a, b) => b.frac - a.frac || a.k.localeCompare(b.k))
  for (const row of raw) {
    const extra = left > 0 ? 1 : 0
    out.set(row.k, row.floor + extra)
    left -= extra
  }
  return out
}

export function forecastPaceOnDay(monthForecast: number, day: number, days: number): number {
  if (days <= 0) return 0
  return (monthForecast * day) / days
}
