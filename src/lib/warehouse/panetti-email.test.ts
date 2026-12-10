import { expect, it } from 'vitest'
import { trackingEmail } from './tracking-mail'
import { panettiSample } from './panetti-sample'

it('renders the approved layout with an order reference, an actual carrier link and a delivery address', () => {
  const mail = trackingEmail(panettiSample)
  for (const content of ['logo-white.png', 'hero.jpg', 'Snart er det pizzakveld', '473325380100010001',
    'Sporingsnummer', 'Spor pakken', 'Pizzetta Pro', 'Leveringsadresse', 'Storgata 1', 'Forbered den første kvelden',
    'nærmeste hentested', 'post@panetti.no', '5 år', '60&nbsp;000+', 'Italiensk']) {
    expect(mail.html).toContain(content)
  }
  expect(mail.html).toContain('https://tracking.bring.com/tracking/473325380100010001')
  expect(mail.html).not.toContain('<button')
  expect(mail.subject).toBe('Pakken din er på vei! (ordre #10842)')
  expect(mail.text).toContain('nærmeste hentested')
})
it('supports DHL and hides oven-specific material and absent shipping details for other products', () => {
  const mail = trackingEmail({ ...panettiSample, carrier: 'DHL', english: true, details: {
    ...panettiSample.details, items: [{ name: '<Cup>', quantity: 2 }], address: [], stage: 'ready',
  } })
  expect(mail.html).toContain('DHL')
  expect(mail.html).toContain('tracking-freight.html?tracking-id=473325380100010001&amp;submit=1')
  expect(mail.html).toContain('&lt;Cup&gt;')
  expect(mail.html).not.toMatch(/oven\.jpg|Storgata|Shipping address|pizza night/i)
  expect(mail.html).toContain('Tracking ready')
})
