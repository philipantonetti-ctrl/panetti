/**
 * The nine customer shops the tracking email can speak for.
 *
 * panetti.com is the warehouse XML shop, not one of these storefronts.
 * Massasjepistoler and Bellino are separate brands and are not included.
 *
 * Carrier is shop-carrier.ts, which the warehouse XML path already uses:
 * Nordic Panetti shops are Bring, Germany and every Mazzetti shop are DHL.
 * A parcel the carrier lookup has already identified can override that when
 * the email is sent (see process-report-mail.ts).
 *
 * Contact addresses are the ones published on each shop, or the mailbox the
 * repo already seeds. panetti.no stays post@panetti.no, the address production
 * already sends from. mazzetti.dk publishes no address and has no mailbox in
 * the repo, so a send waits for reminderSenderEmail or an inbox.
 */
import type { TrackingCarrier } from './shop-carrier'

export type TrackingLanguage = 'nb' | 'sv' | 'da' | 'fi' | 'de'
export type TrackingBrand = 'panetti' | 'mazzetti'

export type TrackingShop = {
  domain: string
  brand: TrackingBrand
  brandName: string
  language: TrackingLanguage
  country: 'NO' | 'SE' | 'DK' | 'FI' | 'DE'
  currency: 'NOK' | 'SEK' | 'DKK' | 'EUR'
  carrier: TrackingCarrier
  /** Gross = net × vat. Standard VAT, not a reduced food rate. */
  vat: number
  timeZone: string
  /** Public From/reply address. Null when the shop has not published one and the repo has no mailbox. */
  contact: string | null
  site: string
  tagline: string
  instagram: string | null
  tiktok: string | null
  headerBg: string
  footerBg: string
  btn: string
  btnDark: string
  btnText: string
  accent: string
  logo: string
  logoSm: string
  logoW: string
  logoH: string
  logoSmH: string
  trust: [string, string, string, string, string, string]
}

const panettiLogo = {
  headerBg: '#000000', footerBg: '#000000', btn: '#ff4500', btnDark: '#e63200', btnText: '#ffffff', accent: '#d9a441',
  logo: 'logo-white.png', logoSm: 'logo-white-sm.png', logoW: '180', logoH: '91', logoSmH: '50',
}

/** #47704c is the green baked into the Mazzetti wordmark file, so the header matches the logo. */
const mazzettiLogo = {
  headerBg: '#47704c', footerBg: '#47704c', btn: '#3bb54a', btnDark: '#2f9a3c', btnText: '#ffffff', accent: '#C9A96A',
  logo: 'mazzetti-logo-white.png', logoSm: 'mazzetti-logo-white.png', logoW: '220', logoH: '52', logoSmH: '33',
}

export const TRACKING_SHOPS: TrackingShop[] = [
  {
    domain: 'panetti.no', brand: 'panetti', brandName: 'Panetti', language: 'nb', country: 'NO', currency: 'NOK',
    carrier: 'BRING', vat: 1.25, timeZone: 'Europe/Oslo', contact: 'post@panetti.no', site: 'https://panetti.no',
    tagline: 'Italiensk design', instagram: 'https://www.instagram.com/panettinorge/', tiktok: 'https://www.tiktok.com/@panettinordics',
    ...panettiLogo, trust: ['5 år', 'Garanti', '60&nbsp;000+', 'Pizzaovner solgt', 'Italiensk', 'Design'],
  },
  {
    domain: 'panetti.se', brand: 'panetti', brandName: 'Panetti', language: 'sv', country: 'SE', currency: 'SEK',
    carrier: 'BRING', vat: 1.25, timeZone: 'Europe/Stockholm', contact: 'info@panetti.se', site: 'https://panetti.se',
    tagline: 'Italiensk design', instagram: 'https://www.instagram.com/panettinorge/', tiktok: 'https://www.tiktok.com/@panettinordics',
    ...panettiLogo, trust: ['5 år', 'Garanti', '60&nbsp;000+', 'Pizzaugnar sålda', 'Italiensk', 'Design'],
  },
  {
    domain: 'panetti.dk', brand: 'panetti', brandName: 'Panetti', language: 'da', country: 'DK', currency: 'DKK',
    carrier: 'BRING', vat: 1.25, timeZone: 'Europe/Copenhagen', contact: 'kundeservice@panetti.dk', site: 'https://panetti.dk',
    tagline: 'Italiensk design', instagram: 'https://www.instagram.com/panettidanmark/', tiktok: 'https://www.tiktok.com/@panettidanmark',
    ...panettiLogo, trust: ['5 år', 'Garanti', '60.000+', 'Pizzaovne solgt', 'Italiensk', 'Design'],
  },
  {
    domain: 'panetti.fi', brand: 'panetti', brandName: 'Panetti', language: 'fi', country: 'FI', currency: 'EUR',
    carrier: 'BRING', vat: 1.255, timeZone: 'Europe/Helsinki', contact: 'info@panetti.fi', site: 'https://www.panetti.fi',
    tagline: 'Italialaista muotoilua', instagram: 'https://www.instagram.com/panettisuomi/', tiktok: 'https://www.tiktok.com/@panettinordics',
    ...panettiLogo, trust: ['5 vuotta', 'Takuu', '60&nbsp;000+', 'Pizzauunia myyty', 'Italialainen', 'Muotoilu'],
  },
  {
    domain: 'panetti.de', brand: 'panetti', brandName: 'Panetti', language: 'de', country: 'DE', currency: 'EUR',
    carrier: 'DHL', vat: 1.19, timeZone: 'Europe/Berlin', contact: 'support@panetti.de', site: 'https://www.panetti.de',
    tagline: 'Italienisches Design', instagram: 'https://www.instagram.com/panettideutschland/', tiktok: null,
    ...panettiLogo, trust: ['5 Jahre', 'Garantie', '60.000+', 'Pizzaöfen verkauft', 'Italienisches', 'Design'],
  },
  {
    domain: 'mazzetti.no', brand: 'mazzetti', brandName: 'Mazzetti', language: 'nb', country: 'NO', currency: 'NOK',
    carrier: 'DHL', vat: 1.25, timeZone: 'Europe/Oslo', contact: 'support@mazzetti.no', site: 'https://www.mazzetti.no',
    tagline: 'Massasje hjemme', instagram: 'https://www.instagram.com/mazzettinordics/', tiktok: null,
    ...mazzettiLogo, trust: ['5 år', 'Garanti', 'Gratis', 'Frakt', 'Hjem', 'Til deg'],
  },
  {
    domain: 'mazzetti.se', brand: 'mazzetti', brandName: 'Mazzetti', language: 'sv', country: 'SE', currency: 'SEK',
    carrier: 'DHL', vat: 1.25, timeZone: 'Europe/Stockholm', contact: 'info@mazzetti.se', site: 'https://www.mazzetti.se',
    tagline: 'Massage hemma', instagram: 'https://www.instagram.com/mazzettinordics/', tiktok: null,
    ...mazzettiLogo, trust: ['5 år', 'Garanti', 'Fri', 'Frakt', 'Hem', 'Till dig'],
  },
  {
    domain: 'mazzetti.dk', brand: 'mazzetti', brandName: 'Mazzetti', language: 'da', country: 'DK', currency: 'DKK',
    carrier: 'DHL', vat: 1.25, timeZone: 'Europe/Copenhagen', contact: null, site: 'https://www.mazzetti.dk',
    tagline: 'Massage derhjemme', instagram: 'https://www.instagram.com/mazzettinordics/', tiktok: null,
    ...mazzettiLogo, trust: ['5 år', 'Garanti', 'Gratis', 'Fragt', 'Hjem', 'Til dig'],
  },
  {
    domain: 'mazzetti.fi', brand: 'mazzetti', brandName: 'Mazzetti', language: 'fi', country: 'FI', currency: 'EUR',
    carrier: 'DHL', vat: 1.255, timeZone: 'Europe/Helsinki', contact: 'info@mazzetti.fi', site: 'https://mazzetti.fi',
    tagline: 'Hierontaa kotiin', instagram: 'https://www.instagram.com/mazzettinordics/', tiktok: null,
    ...mazzettiLogo, trust: ['5 vuotta', 'Takuu', 'Ilmainen', 'Toimitus', 'Kotiin', 'Asti'],
  },
]

const byDomain = new Map(TRACKING_SHOPS.map(shop => [shop.domain, shop]))

export function trackingShop(domain: string) {
  return byDomain.get(domain.trim().toLowerCase().replace(/^www\./, ''))
}

const DHL_SITE: Record<TrackingShop['country'], string> = {
  NO: 'no-no', SE: 'se-sv', DK: 'dk-da', FI: 'fi-fi', DE: 'de-de',
}

/**
 * The link a customer in this country should open.
 *
 * Bring is one site for every Nordic country. DHL's 18-digit piece id (the
 * KolliID) opens the unified tracking page; a shorter freight consignment
 * opens the freight page. The locale is the shop's own DHL site. de-de was
 * checked against DHL's freight page; the other locales use the same path.
 */
export function customerTrackingUrl(number: string, carrier: TrackingCarrier, country: TrackingShop['country']) {
  const id = encodeURIComponent(number)
  if (carrier === 'BRING') return `https://tracking.bring.com/tracking/${id}`
  const site = DHL_SITE[country]
  if (/^\d{18}$/.test(number)) return `https://www.dhl.com/${site}/home/tracking.html?tracking-id=${id}`
  return `https://www.dhl.com/${site}/home/tracking/tracking-freight.html?tracking-id=${id}&submit=1`
}

const LOCALE: Record<TrackingLanguage, string> = {
  nb: 'nb-NO', sv: 'sv-SE', da: 'da-DK', fi: 'fi-FI', de: 'de-DE',
}

export function formatShopDate(date: Date, language: TrackingLanguage, timeZone: string) {
  return new Intl.DateTimeFormat(LOCALE[language], { day: 'numeric', month: 'long', year: 'numeric', timeZone }).format(date)
}

export function formatShopMoney(amount: number, shop: Pick<TrackingShop, 'language' | 'currency'>, html: boolean) {
  const rounded = Math.round(amount)
  const space = shop.language === 'de' ? '.' : html ? '&nbsp;' : '\u00a0'
  const grouped = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, space)
  const unit = shop.currency === 'EUR' ? '€' : 'kr'
  const gap = html ? '&nbsp;' : '\u00a0'
  return `${grouped}${gap}${unit}`
}
