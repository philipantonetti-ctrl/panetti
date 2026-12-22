/**
 * Which country a shop sells into.
 *
 * Shops have no country column. The name and the domain are what people
 * actually use - "Panetti Norway", "Mazzetti.no" - and currency is the
 * fallback for NOK/SEK/DKK. EUR is Finland and Germany both, so a EUR shop
 * with no country in its name stays unknown rather than guessed.
 */

export const MARKET_COUNTRIES = ['NO', 'SE', 'DK', 'FI', 'DE'] as const
export type MarketCountry = (typeof MARKET_COUNTRIES)[number]

export const COUNTRY_LABEL: Record<MarketCountry, string> = {
  NO: 'Norway',
  SE: 'Sweden',
  DK: 'Denmark',
  FI: 'Finland',
  DE: 'Germany',
}

const NAME_HINTS: { country: MarketCountry; pattern: RegExp }[] = [
  { country: 'NO', pattern: /\bnorway\b|\.no\b/i },
  { country: 'SE', pattern: /\bsweden\b|\bsverige\b|\.se\b/i },
  { country: 'DK', pattern: /\bdenmark\b|\bdanmark\b|\.dk\b/i },
  { country: 'FI', pattern: /\bfinland\b|\bsuomi\b|\.fi\b/i },
  { country: 'DE', pattern: /\bgermany\b|\bdeutschland\b|\.de\b/i },
]

export function shopCountry(shop: {
  name: string
  currency: string
  wooUrl?: string | null
}): MarketCountry | null {
  const haystack = `${shop.name} ${shop.wooUrl ?? ''}`
  for (const hint of NAME_HINTS) {
    if (hint.pattern.test(haystack)) return hint.country
  }
  if (shop.currency === 'NOK') return 'NO'
  if (shop.currency === 'SEK') return 'SE'
  if (shop.currency === 'DKK') return 'DK'
  return null
}

export function isMarketCountry(value: string | null | undefined): value is MarketCountry {
  return !!value && (MARKET_COUNTRIES as readonly string[]).includes(value.toUpperCase())
}

/** Panetti's Norwegian store, however the shop was named. */
export function isPanettiNorway(name: string): boolean {
  const n = name.trim().toLowerCase()
  return n === 'panetti norway' || n === 'panetti no' || n === 'panetti.no'
}
