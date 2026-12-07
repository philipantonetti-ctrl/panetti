export type TrackingCarrier = 'BRING' | 'DHL'

const carriers = new Map<string, TrackingCarrier>([
  ['panetti.no', 'BRING'],
  ['panetti.se', 'BRING'],
  ['panetti.dk', 'BRING'],
  ['panetti.fi', 'BRING'],
  ['panetti.de', 'DHL'],
  ['mazzetti.no', 'DHL'],
  ['mazzetti.se', 'DHL'],
  ['mazzetti.dk', 'DHL'],
  ['mazzetti.fi', 'DHL'],
])

export function carrierForShop(domain: string) {
  return carriers.get(domain.trim().toLowerCase().replace(/^www\./, ''))
}
