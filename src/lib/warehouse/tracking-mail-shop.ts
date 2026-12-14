/**
 * The tracking email for every shop except the approved panetti.no + Bring letter.
 * Same layout, with that shop's language, currency, carrier link and, for Mazzetti, branding.
 */
import { escapeHtml } from './panetti-email'
import { TRACKING_EMAIL_TEMPLATE } from './tracking-email-template'
import { anchorsWrappingBlocks, trackingAssetBase, type PremiumLine } from './tracking-mail-premium'
import { copyFor, resolveLine, selectVariant, thumbFor } from './tracking-variants'
import { CHROME, mazzettiSubject, mazzettiTiles, mazzettiWords, panettiTile, panettiWords } from './tracking-copy'
import {
  customerTrackingUrl, formatShopDate, formatShopMoney, type TrackingShop,
} from './tracking-shops'
import type { TrackingCarrier } from './shop-carrier'

function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{\{(\w+)\}\}/g, (token, key: string) => {
    if (!(key in values)) throw new Error('Missing email token ' + key)
    return values[key]
  })
}

function heroBlock(file: string, alt: string, base: string) {
  return `            <tr>
              <td align="center" style="padding:0; font-size:0; line-height:0;">
                <img class="hero-img" src="${base}${file}" width="600" height="338" alt="${escapeHtml(alt)}" style="display:block; width:100%; max-width:600px; height:auto; border:0;">
              </td>
            </tr>`
}

function orderTable(lines: PremiumLine[], total: number, base: string, shop: TrackingShop, fallbackThumb: string | null) {
  const chrome = CHROME[shop.language]
  const rows = lines.map(line => {
    const file = thumbFor(resolveLine(line)) ?? (shop.brand === 'mazzetti' ? fallbackThumb : null)
    const img = file
      ? `<img src="${base}${file}" width="72" height="72" alt="${escapeHtml(line.name)}" style="display:block; width:72px; height:72px; border:1px solid #e8e0d2; border-radius:8px; background-color:#ffffff;">`
      : '<div style="width:72px; height:72px; border:1px solid #e8e0d2; border-radius:8px; background-color:#ffffff; font-size:0; line-height:0;">&nbsp;</div>'
    const price = line.gross ? formatShopMoney(line.gross * line.qty, shop, true) : chrome.included
    return `                  <tr>
                    <td width="72" valign="top" style="padding:0 16px 14px 0;">${img}</td>
                    <td valign="middle" style="padding:0 0 14px 0; font-family:Helvetica, Arial, sans-serif;">
                      <p style="margin:0 0 4px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:15px; line-height:20px; font-weight:700; color:#1a1a1a;">${escapeHtml(line.name)}</p>
                      <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:13px; line-height:18px; color:#6b6b6b;">${chrome.qty}: ${line.qty}</p>
                    </td>
                    <td width="90" valign="middle" align="right" style="padding:0 0 14px 0; font-family:Helvetica, Arial, sans-serif; font-size:15px; line-height:20px; font-weight:700; color:#1a1a1a; white-space:nowrap;">${price}</td>
                  </tr>
`
  }).join('')
  return `                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
${rows}                  <tr><td colspan="3" style="padding:4px 0 0 0; border-bottom:1px solid #e8e0d2; font-size:0; line-height:0;">&nbsp;</td></tr>
                  <tr>
                    <td colspan="2" style="padding:14px 0 0 0; font-family:Helvetica, Arial, sans-serif; font-size:15px; line-height:20px; font-weight:700; color:#1a1a1a;">${chrome.total}</td>
                    <td align="right" style="padding:14px 0 0 0; font-family:Helvetica, Arial, sans-serif; font-size:15px; line-height:20px; font-weight:700; color:#1a1a1a; white-space:nowrap;">${formatShopMoney(total, shop, true)}</td>
                  </tr>
                </table>`
}

function tileCell(file: string, alt: string, title: string, blurb: string, url: string, base: string) {
  const href = escapeHtml(url)
  return `                    <td class="tile" width="162" valign="top" style="padding:0;">
                      <a href="${href}" target="_blank" style="text-decoration:none; color:#1a1a1a;">
                        <img class="tile-img" src="${base}${file}" width="162" height="122" alt="${escapeHtml(alt)}" style="display:block; width:100%; height:auto; border:0; border-radius:8px;">
                      </a>
                      <p style="margin:10px 0 4px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:13px; line-height:18px; font-weight:700; color:#1a1a1a;"><a href="${href}" target="_blank" style="text-decoration:none; color:#1a1a1a;">${escapeHtml(title)}</a></p>
                      <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:12px; line-height:17px; color:#6b6b6b;"><a href="${href}" target="_blank" style="text-decoration:none; color:#6b6b6b;">${escapeHtml(blurb)}</a></p>
                    </td>`
}

function tilesSection(title: string | null, cells: string[], shop: TrackingShop) {
  if (!cells.length || !title) return '            <tr><td style="font-size:0; line-height:0; height:8px;">&nbsp;</td></tr>'
  const joined = cells.join('\n                    <td class="tile-spacer" width="16" style="font-size:0; line-height:0;">&nbsp;</td>\n')
  return `            <tr>
              <td class="pad-body" style="padding:40px 48px 12px 48px;">
                <p style="margin:0 0 6px 0; padding:0; text-align:center; font-family:Helvetica, Arial, sans-serif; font-size:11px; line-height:14px; letter-spacing:0.22em; text-transform:uppercase; font-weight:700; color:${shop.accent};">${CHROME[shop.language].waiting}</p>
                <p style="margin:0 0 24px 0; padding:0; text-align:center; font-family:Georgia, 'Times New Roman', Times, serif; font-size:22px; line-height:28px; font-weight:400; color:#1a1a1a;">${escapeHtml(title)}</p>
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                  <tr>
${joined}
                  </tr>
                </table>
              </td>
            </tr>`
}

function social(shop: TrackingShop, base: string) {
  const items: [string, string, string][] = []
  if (shop.instagram) items.push([shop.instagram, 'icon-instagram.png', 'Instagram'])
  if (shop.tiktok) items.push([shop.tiktok, 'icon-tiktok.png', 'TikTok'])
  if (!items.length) return ''
  const cells = items.map(([url, file, alt]) => `                    <td style="padding:0 8px;">
                      <a href="${url}" target="_blank" style="text-decoration:none;">
                        <img src="${base}${file}" width="22" height="22" alt="${alt}" style="display:block; width:22px; height:22px; border:0;">
                      </a>
                    </td>
`).join('')
  return `                <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto 20px auto;">
                  <tr>
${cells}                  </tr>
                </table>`
}

export function renderShopTrackingEmail(input: {
  shop: TrackingShop
  carrier: TrackingCarrier
  lines: PremiumLine[]
  orderNumber: string
  orderTotal: number
  orderDate: Date
  address: string[]
  firstName: string | null
  parcels: string[]
  /** Bare address in the footer. Falls back to the shop's published contact. */
  contact?: string | null
  timeZone?: string
  assetBase?: string
}) {
  const shop = input.shop
  const chrome = CHROME[shop.language]
  const carrierName = input.carrier === 'BRING' ? 'Bring' : 'DHL'
  const parcels = input.parcels.length ? input.parcels : []
  const n = Math.max(parcels.length, 1)
  const base = input.assetBase ?? trackingAssetBase()
  const priced = input.lines.find(line => line.net > 0)
  const lineName = priced?.name ?? input.lines[0]?.name ?? null
  let hero: { file: string; alt: string } | null
  let words
  let tileCells: string[]
  if (shop.brand === 'mazzetti') {
    words = mazzettiWords(shop.language, carrierName, parcels.length || 1)
    hero = { file: 'mazzetti-hero-chair.jpg', alt: words.heroAlt }
    tileCells = mazzettiTiles(shop.language).map(tile => tileCell(tile.file, tile.alt, tile.title, tile.blurb, tile.url, base))
  } else {
    const { variant, ctx } = selectVariant(input.lines)
    const bought = input.lines.filter(line => line.net > 0).map(line => line.sku).filter((sku): sku is string => Boolean(sku))
    const structure = copyFor(variant, ctx, carrierName, parcels.length || 1, bought)
    words = panettiWords(shop.language, variant, ctx, carrierName, parcels.length || 1, lineName)
    hero = structure.hero ? { file: structure.hero.file, alt: words.heroAlt } : null
    tileCells = structure.tiles.flatMap(key => {
      const text = panettiTile(shop.language, key)
      const catalogFile = tileFile(key)
      if (!text || !catalogFile) return []
      return [tileCell(catalogFile, text.alt, text.title, text.blurb, text.url, base)]
    })
  }
  const first = (input.firstName ?? '').trim()
  const subject = shop.brand === 'mazzetti' ? mazzettiSubject(shop.language, input.orderNumber) : chrome.subject(input.orderNumber)
  const label = n > 1 ? chrome.trackMany : chrome.trackOne
  const urls = parcels.map(parcel => customerTrackingUrl(parcel, input.carrier, shop.country))
  const trackNumbers = n > 1
    ? parcels.map((parcel, i) => `<a href="${escapeHtml(urls[i])}" target="_blank" style="color:#1a1a1a; text-decoration:none;">${escapeHtml(parcel)}</a>`).join('<br>')
    : escapeHtml(parcels[0] ?? '')
  const contact = (input.contact ?? shop.contact)?.trim() || null
  const help = contact ? chrome.help : chrome.helpNoAddress
  const mail = contact ?? ''
  const zone = input.timeZone?.trim() || shop.timeZone
  const html = fill(TRACKING_EMAIL_TEMPLATE, {
    lang: shop.language, subject: escapeHtml(subject), preheader: escapeHtml(chrome.preheader(words.headline, carrierName)),
    greeting: escapeHtml(chrome.greeting(first || null)), intro: escapeHtml(words.intro), eyebrow: escapeHtml(words.eyebrow),
    headline: escapeHtml(words.headline),
    status_line: escapeHtml(input.carrier === 'BRING' ? chrome.statusBring : chrome.statusDhl),
    hero_block: hero ? heroBlock(hero.file, hero.alt, base) : '',
    track_url: escapeHtml(urls[0] ?? customerTrackingUrl('', input.carrier, shop.country)),
    track_numbers: trackNumbers, track_label: label,
    carrier: carrierName, carrier_label: chrome.carrier, order_number: escapeHtml(input.orderNumber),
    order_date: escapeHtml(formatShopDate(input.orderDate, shop.language, zone)),
    address: input.address.map(line => escapeHtml(line)).join('<br>\n                  '),
    order_table: orderTable(input.lines, input.orderTotal, base, shop, 'mazzetti-hero-chair.jpg'),
    tiles_section: tilesSection(words.tilesTitle, tileCells, shop), ASSET_BASE: base,
    steps_alt: chrome.stepsAlt, btn_label: chrome.trackBtn, your_order: chrome.yourOrder,
    addr_label: chrome.address, order_no_label: chrome.orderNo, help,
    mail_link: contact ? ` <a href="mailto:${escapeHtml(contact)}" style="color:${shop.btn}; text-decoration:none; font-weight:700;">${escapeHtml(contact)}</a>` : '',
    footer_mail: contact ? `<a href="mailto:${escapeHtml(contact)}" style="color:${shop.accent}; text-decoration:none;">${escapeHtml(contact)}</a>` : '',
    tr0: shop.trust[0], tr1: shop.trust[1], tr2: shop.trust[2], tr3: shop.trust[3], tr4: shop.trust[4], tr5: shop.trust[5],
    brand: shop.brandName, tag: shop.tagline, mail, site: shop.site, site_host: shop.domain,
    logo: shop.logo, logo_sm: shop.logoSm, logo_w: shop.logoW, logo_h: shop.logoH, logo_sm_h: shop.logoSmH,
    social: social(shop, base), btn: shop.btn, btn_dark: shop.btnDark, btn_text: shop.btnText, accent: shop.accent,
    step0: chrome.steps[0], step1: chrome.steps[1], step2: chrome.steps[2], step3: chrome.steps[3],
    header_bg: shop.headerBg, footer_bg: shop.footerBg,
  })
  if (anchorsWrappingBlocks(html).length) throw new Error('Tracking email wrapped a block in a link')
  const text = [
    subject, '', words.headline, '', chrome.greeting(first || null), '', words.intro, '',
    `${label}: ${parcels.join(', ')}`,
    ...parcels.map((parcel, i) => `${chrome.trackBtn}: ${urls[i]}`),
    `${chrome.carrier}: ${carrierName}`, input.carrier === 'BRING' ? chrome.statusBring : chrome.statusDhl, '',
    `${chrome.orderNo} ${input.orderNumber} - ${formatShopDate(input.orderDate, shop.language, zone)}`,
    ...input.lines.map(line => `${line.qty} x ${line.name}  ${line.gross ? formatShopMoney(line.gross * line.qty, shop, false) : chrome.included}`),
    `${chrome.total}: ${formatShopMoney(input.orderTotal, shop, false)}`, '',
    ...input.address, '',
    contact ? `${chrome.help} ${contact}` : chrome.helpNoAddress,
    `${shop.brandName} - ${shop.tagline} | ${shop.site}`, '',
  ].join('\n')
  const variant = shop.brand === 'mazzetti' ? 'mazzetti' : selectVariant(input.lines).variant
  return { subject, text, html, variant }
}

const TILE_FILES: Record<string, string> = {
  guide_dough: 'tile-deig.jpg', guide_start: 'tile-start.jpg', guide_tips: 'tile-tips.jpg',
  help_preheat: 'tile-oven-preheat.jpg', help_stone: 'tile-oven-stone.jpg',
  mix_knead: 'tile-mix-knead.jpg', mix_dish: 'tile-mix-dish.jpg', mix_faq: 'tile-mix-all.jpg',
  chef_can: 'tile-chef-can.jpg', chef_prog: 'tile-chef-programs.jpg', chef_box: 'tile-chef-box.jpg',
  promix_blender: 'tile-promix-blender.jpg', promix_grinder: 'tile-promix-grinder.jpg',
  promix_shredder: 'tile-promix-shredder.jpg', promix_pasta: 'tile-promix-pasta.jpg',
}

function tileFile(key: string) {
  return TILE_FILES[key] ?? null
}
