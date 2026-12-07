import { describe, expect, it } from 'vitest'
import { readTrackingDelivery, trackingEmail } from './tracking-mail'

const property = (name: string, value: string) =>
  `<CustomerOrderDeliveryCustomProperty><Name>${name}</Name><Value>${value}</Value></CustomerOrderDeliveryCustomProperty>`
const properties = [
  property('Webshop', 'panetti.no'), property('Webshop order number', '00123'),
  property('Tracking reference', 'LEDTEK-032700'), property('Carrier', 'Bring'),
].join('')
const xml = (props: string) => `<NYCE.LOGIC><Data><CustomerOrderDelivery><CustomerOrders><CustomerOrder><Number>95367</Number></CustomerOrder></CustomerOrders><CustomProperties>${props}</CustomProperties></CustomerOrderDelivery></Data></NYCE.LOGIC>`

describe('S3PL tracking email', () => {
  it.each([
    ['Panetti.no', 'BRING'], ['www.Panetti.se', 'BRING'], ['panetti.dk', 'BRING'], ['panetti.fi', 'BRING'],
    ['panetti.de', 'DHL'], ['mazzetti.no', 'DHL'], ['mazzetti.se', 'DHL'], ['mazzetti.dk', 'DHL'], ['mazzetti.fi', 'DHL'],
  ])('uses the reference link for %s without a carrier field', (shop, expected) => {
    const delivery = readTrackingDelivery(xml(properties.replace('panetti.no', shop).replace(property('Carrier', 'Bring'), '')))
    expect(delivery.carrier).toBe(expected)
    const link = expected === 'BRING' ? 'https://tracking.bring.com/tracking/LEDTEK-032700'
      : 'https://www.dhl.com/se-en/home/tracking/tracking-freight.html?tracking-id=LEDTEK-032700&submit=1'
    expect(trackingEmail({ ...delivery, name: null, brand: 'Test' }).text).toContain(link)
  })
  it('uses the shop rule even if a legacy XML carrier differs', () => {
    expect(readTrackingDelivery(xml(properties.replace('panetti.no', 'mazzetti.no'))).carrier).toBe('DHL')
  })
  it('reads the webshop identity and shared reference without using warehouse or parcel numbers', () => {
    expect(readTrackingDelivery(xml(properties))).toEqual({
      shop: 'panetti.no', orderNumber: '00123', reference: 'LEDTEK-032700', carrier: 'BRING',
    })
  })
  it('rejects missing, ambiguous, unsupported and malformed delivery information', () => {
    const unmapped = properties.replace('panetti.no', 'shop.example')
    for (const input of [xml(''), xml(unmapped + property('Carrier', 'DHL')), xml(unmapped.replace('Bring', 'Other')), xml(unmapped.replace(property('Carrier', 'Bring'), '')), xml(properties).slice(0, -5)]) {
      expect(() => readTrackingDelivery(input)).toThrow()
    }
  })
  it.each([
    ['BRING', 'https://tracking.bring.com/tracking/LEDTEK-032700'],
    ['DHL', 'https://www.dhl.com/se-en/home/tracking/tracking-freight.html?tracking-id=LEDTEK-032700&submit=1'],
  ] as const)('renders the %s order link in HTML and plain text', (carrier, url) => {
    const mail = trackingEmail({ carrier, reference: 'LEDTEK-032700', orderNumber: '00123', name: 'Anna', brand: 'A&B' })
    expect(mail.text).toContain(url)
    expect(mail.html).toContain(url.replaceAll('&', '&amp;'))
    expect(mail.html).toContain('Spor bestillingen din')
    expect(mail.html).toContain('A&amp;B')
    expect(mail.subject).toContain('00123')
  })
})
