import { expect, it } from 'vitest'
import { anchorsWrappingBlocks } from './tracking-mail-premium'
import { renderShopTrackingEmail } from './tracking-mail-shop'
import { TRACKING_SHOPS, customerTrackingUrl, type TrackingShop } from './tracking-shops'
import type { PremiumLine } from './tracking-mail-premium'

const BASE = 'https://panetti.vercel.app/trk/trk-'
const OVEN: PremiumLine = {
  sku: 'PANPIZPRO', productId: '20532', name: 'Pizzetta Pro', qty: 1, net: 3000, gross: 3999,
}
const CHAIR: PremiumLine = {
  sku: 'MACBL661', productId: '1', name: 'Advanced Comfort', qty: 1, net: 30000, gross: 39999,
}

function render(shop: TrackingShop) {
  const chair = shop.brand === 'mazzetti'
  return renderShopTrackingEmail({
    shop, carrier: shop.carrier, lines: [chair ? CHAIR : OVEN],
    orderNumber: '10842', orderTotal: chair ? 39999 : 3999, orderDate: new Date('2026-12-05T12:00:00Z'),
    address: ['Ada Nordmann', 'Storgata 1'], firstName: 'Ada', parcels: ['473325380100010001'],
    assetBase: BASE,
  })
}

it('uses the confirmed Gorgias addresses for Mazzetti Norway and Denmark', () => {
  const norway = TRACKING_SHOPS.find(shop => shop.domain === 'mazzetti.no')!
  const denmark = TRACKING_SHOPS.find(shop => shop.domain === 'mazzetti.dk')!
  expect(norway.contact).toBe('kontakt@mazzetti.no')
  expect(denmark.contact).toBe('kundeservice@mazzetti.dk')
  expect(render(norway).html).toContain('mailto:kontakt@mazzetti.no')
  expect(render(denmark).html).toContain('mailto:kundeservice@mazzetti.dk')
  expect(render(denmark).text).toContain('kundeservice@mazzetti.dk')
})

it('points each country at its own carrier page', () => {
  expect(customerTrackingUrl('473325380100010001', 'BRING', 'SE')).toBe('https://tracking.bring.com/tracking/473325380100010001')
  expect(customerTrackingUrl('473325380100010001', 'DHL', 'DE')).toBe('https://www.dhl.com/de-de/home/tracking.html?tracking-id=473325380100010001')
  expect(customerTrackingUrl('6106283101', 'DHL', 'FI')).toBe('https://www.dhl.com/fi-fi/home/tracking/tracking-freight.html?tracking-id=6106283101&submit=1')
  expect(customerTrackingUrl('473325380100010001', 'DHL', 'NO')).toContain('/no-no/')
})

it.each(TRACKING_SHOPS.filter(shop => shop.domain !== 'panetti.no'))('renders $domain in its own language', shop => {
  const mail = render(shop)
  expect(anchorsWrappingBlocks(mail.html), shop.domain).toEqual([])
  expect(mail.html).toContain(`lang="${shop.language}"`)
  expect(mail.html).toContain(shop.domain)
  expect(mail.html).toContain(shop.contact ?? 'Svar på denne mail')
  expect(mail.html).not.toContain('Snart er det pizzakveld')
  expect(mail.subject).toContain('10842')
  const url = customerTrackingUrl('473325380100010001', shop.carrier, shop.country)
  expect(mail.html).toContain(url.replaceAll('&', '&amp;'))
  expect(mail.text).toContain(url)
  if (shop.currency === 'EUR') expect(mail.html).toContain('€')
  else expect(mail.html).toContain('kr')
  if (shop.brand === 'mazzetti') {
    expect(mail.html).toContain('mazzetti-hero-chair.jpg')
    expect(mail.html).toContain('mazzetti-logo-white.png')
    expect(mail.html).toContain('#47704c')
    expect(mail.text.toLowerCase()).toMatch(/garanti|takuu/)
    expect(mail.text.toLowerCase()).toMatch(/frakt|fragt|toimitus|gratis|fri |ilmainen/)
  } else {
    expect(mail.html).toContain('logo-white.png')
    expect(mail.html).toContain('hero.jpg')
  }
  if (shop.carrier === 'DHL') expect(mail.html).not.toContain('tracking.bring.com')
  if (shop.carrier === 'BRING') expect(mail.html).not.toContain('dhl.com')
})

it('keeps a block element out of every link', () => {
  for (const shop of TRACKING_SHOPS) {
    if (shop.domain === 'panetti.no') continue
    expect(anchorsWrappingBlocks(render(shop).html), shop.domain).toEqual([])
  }
})

it('links the Danish oven email guide tiles to the Danish guide pages', () => {
  const denmark = TRACKING_SHOPS.find(shop => shop.domain === 'panetti.dk')!
  const sweden = TRACKING_SHOPS.find(shop => shop.domain === 'panetti.se')!
  const danish = render(denmark)
  const swedish = render(sweden)
  expect(danish.variant).toBe('a')
  expect(swedish.variant).toBe('a')
  expect(danish.html).toContain('Gør den første aften klar')
  expect(danish.html).toContain('https://panetti.dk/den-perfekte-pizzadej/')
  expect(danish.html).toContain('https://panetti.dk/kom-i-gang-med-pizzetta-pro/')
  expect(danish.html).toContain('https://panetti.dk/tips-foer-foerste-bagning/')
  expect(danish.html).toContain('Den perfekte pizzadej')
  expect(danish.html).toContain('Kom i gang')
  expect(danish.html).toContain('Tips før første bagning')
  expect(danish.html).not.toContain('https://panetti.dk/panetti-pizzetta-pro-elektrisk-pizzaovn/')
  expect(swedish.html).toContain('https://panetti.se/den-perfekta-pizzadegen/')
  expect(swedish.html).toContain('https://panetti.se/kom-igang-med-pizzetta-pro/')
  expect(swedish.html).toContain('https://panetti.se/tips-infor-forsta-graddningen/')
})
