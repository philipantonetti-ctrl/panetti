import { expect, it } from 'vitest'
import { trackingEmail } from './tracking-mail'
import { panettiSample } from './panetti-sample'

it('renders the approved layout with an order reference, an actual carrier link and a delivery address', () => {
  const mail = trackingEmail(panettiSample)
  for (const content of ['wordmark.png', 'oven.jpg', 'Snart er det pizzakveld', 'LEDTEK-EXAMPLE',
    'Sporingsreferanse', 'Spor bestillingen din', 'Pizzetta Pro', 'Leveringsadresse', 'Storgata 1', 'Forbered den første kvelden']) {
    expect(mail.html).toContain(content)
  }
  expect(mail.html).toContain('https://tracking.bring.com/tracking/LEDTEK-EXAMPLE')
  expect(mail.html).not.toContain('<button')
})
it('supports DHL and hides oven-specific material and absent shipping details for other products', () => {
  const mail = trackingEmail({ ...panettiSample, carrier: 'DHL', english: true, details: {
    ...panettiSample.details, items: [{ name: '<Cup>', quantity: 2 }], address: [], stage: 'ready',
  } })
  expect(mail.html).toContain('DHL')
  expect(mail.html).toContain('tracking-freight.html?tracking-id=LEDTEK-EXAMPLE&amp;submit=1')
  expect(mail.html).toContain('&lt;Cup&gt;')
  expect(mail.html).not.toMatch(/oven\.jpg|Storgata|Shipping address|pizza night/i)
  expect(mail.html).toContain('Tracking ready')
})
