import type { trackingEmail } from './tracking-mail'

const address = ['Ola Nordmann', 'Storgata 1', '0155 Oslo', 'Norge']

export const panettiSample = {
  shop: 'panetti.no', panetti: true, carrier: 'BRING', name: 'Ola Nordmann', brand: 'Panetti', orderNumber: '10842',
  reference: '473325380100010001', parcels: ['473325380100010001'], support: 'post@panetti.no',
  orderDate: new Date('2026-12-05T12:00:00Z'), orderTotal: 3999,
  lines: [{ sku: 'PANPIZPRO', productId: '20532', name: 'Panetti Pizzetta Pro – Elektrisk pizzaovn', qty: 1, net: 3999 / 1.25, gross: 3999 }],
  address,
  details: {
    items: [{ name: 'Panetti Pizzetta Pro', quantity: 1, amount: 399900 }],
    total: 399900, currency: 'NOK', date: new Date('2026-12-05T12:00:00Z'), stage: 'shipped',
    address,
  },
} satisfies Parameters<typeof trackingEmail>[0]
