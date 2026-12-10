import { panettiAsset } from './panetti-email'
import type { trackingEmail } from './tracking-mail'

export const panettiSample = {
  panetti: true, carrier: 'BRING', name: 'Ola', brand: 'Panetti', orderNumber: '10842', reference: 'LEDTEK-EXAMPLE', support: 'post@panetti.no',
  details: {
    items: [{ name: 'Panetti Pizzetta Pro', quantity: 1, image: panettiAsset('pizzetta.jpg'), amount: 499000 }],
    total: 499000, currency: 'NOK', date: new Date('2026-12-05T12:00:00Z'), stage: 'shipped',
    address: ['Ola Nordmann', 'Storgata 1', '0155 Oslo', 'Norge'],
  },
} satisfies Parameters<typeof trackingEmail>[0]
