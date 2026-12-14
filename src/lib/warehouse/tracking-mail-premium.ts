/**
 * The approved panetti.no tracking email.
 *
 * The image, the title and the blurb of a tile are three separate links.
 * Outlook desktop ignores a link wrapped around a block element, so a tile
 * must never put a `<p>` inside an `<a>`.
 */
import { escapeHtml } from './panetti-email'
import { TRACKING_EMAIL_TEMPLATE } from './tracking-email-template'
import { copyFor, resolveLine, selectVariant, thumbFor, tileByKey, type VariantId, type VariantLine } from './tracking-variants'

const VAT = 1.25
const STATUS = 'Bring leverer vanligvis til nærmeste hentested. Du får beskjed fra Bring når pakken er klar til henting.'
const MONTHS = 'januar februar mars april mai juni juli august september oktober november desember'.split(' ')
const BLOCK_IN_ANCHOR = /<a\b[^>]*>[\s\S]*?<(?:p|div|table|h[1-6]|ul|ol|blockquote|section|article)\b/i

export type PremiumLine = VariantLine & { name: string; gross: number }

export function trackingAssetBase(env: NodeJS.ProcessEnv = process.env) {
  return env.TRACKING_EMAIL_ASSET_BASE?.trim() ?? ''
}

/** Net minor units (what the app stores) to the unit gross the customer was shown. 0 stays 0 ("Inkludert"). */
export function unitGrossFromNet(lineNetMinor: number, quantity: number, vat = VAT) {
  if (quantity <= 0 || lineNetMinor <= 0) return 0
  return (lineNetMinor / 100) * vat / quantity
}

export function anchorsWrappingBlocks(html: string) {
  const found: string[] = []
  for (const anchor of html.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) ?? []) {
    if (BLOCK_IN_ANCHOR.test(anchor) || /<(?:p|div|table|h[1-6]|ul|ol|blockquote)\b/i.test(anchor)) found.push(anchor.slice(0, 160))
  }
  return found
}

function moneyHtml(amount: number) {
  const grouped = Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
  return `${grouped}&nbsp;kr`
}

function moneyText(amount: number) {
  const grouped = Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
  return `${grouped} kr`
}

function osloDate(date: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(date)
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? ''
  return `${get('day')}. ${MONTHS[Number(get('month')) - 1]} ${get('year')}`
}

function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{\{(\w+)\}\}/g, (token, key: string) => {
    if (!(key in values)) throw new Error('Missing email token ' + key)
    return values[key]
  })
}

function orderTable(lines: PremiumLine[], total: number, base: string) {
  const rows = lines.map(line => {
    const product = resolveLine(line)
    const thumb = thumbFor(product)
    const img = thumb
      ? `<img src="${base}${thumb}" width="72" height="72" alt="${escapeHtml(line.name)}" style="display:block; width:72px; height:72px; border:1px solid #e8e0d2; border-radius:8px; background-color:#ffffff;">`
      : '<div style="width:72px; height:72px; border:1px solid #e8e0d2; border-radius:8px; background-color:#ffffff; font-size:0; line-height:0;">&nbsp;</div>'
    const price = line.gross ? moneyHtml(line.gross * line.qty) : 'Inkludert'
    return `                  <tr>
                    <td width="72" valign="top" style="padding:0 16px 14px 0;">${img}</td>
                    <td valign="middle" style="padding:0 0 14px 0; font-family:Helvetica, Arial, sans-serif;">
                      <p style="margin:0 0 4px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:15px; line-height:20px; font-weight:700; color:#1a1a1a;">${escapeHtml(line.name)}</p>
                      <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:13px; line-height:18px; color:#6b6b6b;">Antall: ${line.qty}</p>
                    </td>
                    <td width="90" valign="middle" align="right" style="padding:0 0 14px 0; font-family:Helvetica, Arial, sans-serif; font-size:15px; line-height:20px; font-weight:700; color:#1a1a1a; white-space:nowrap;">${price}</td>
                  </tr>
`
  }).join('')
  return `                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
${rows}                  <tr><td colspan="3" style="padding:4px 0 0 0; border-bottom:1px solid #e8e0d2; font-size:0; line-height:0;">&nbsp;</td></tr>
                  <tr>
                    <td colspan="2" style="padding:14px 0 0 0; font-family:Helvetica, Arial, sans-serif; font-size:15px; line-height:20px; font-weight:700; color:#1a1a1a;">Totalt</td>
                    <td align="right" style="padding:14px 0 0 0; font-family:Helvetica, Arial, sans-serif; font-size:15px; line-height:20px; font-weight:700; color:#1a1a1a; white-space:nowrap;">${moneyHtml(total)}</td>
                  </tr>
                </table>`
}

function heroBlock(hero: { file: string; alt: string } | null, base: string) {
  if (!hero) return ''
  return `            <tr>
              <td align="center" style="padding:0; font-size:0; line-height:0;">
                <img class="hero-img" src="${base}${hero.file}" width="600" height="338" alt="${escapeHtml(hero.alt)}" style="display:block; width:100%; max-width:600px; height:auto; border:0;">
              </td>
            </tr>`
}

function tileTd(file: string, alt: string, title: string, blurb: string, url: string, base: string) {
  const href = escapeHtml(url)
  return `                    <td class="tile" width="162" valign="top" style="padding:0;">
                      <a href="${href}" target="_blank" style="text-decoration:none; color:#1a1a1a;">
                        <img class="tile-img" src="${base}${file}" width="162" height="122" alt="${escapeHtml(alt)}" style="display:block; width:100%; height:auto; border:0; border-radius:8px;">
                      </a>
                      <p style="margin:10px 0 4px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:13px; line-height:18px; font-weight:700; color:#1a1a1a;"><a href="${href}" target="_blank" style="text-decoration:none; color:#1a1a1a;">${escapeHtml(title)}</a></p>
                      <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:12px; line-height:17px; color:#6b6b6b;"><a href="${href}" target="_blank" style="text-decoration:none; color:#6b6b6b;">${escapeHtml(blurb)}</a></p>
                    </td>`
}

function tilesSection(title: string | null, keys: string[], base: string) {
  const tiles = keys.map(tileByKey).filter((t): t is NonNullable<typeof t> => Boolean(t))
  if (!tiles.length || !title) return '            <tr><td style="font-size:0; line-height:0; height:8px;">&nbsp;</td></tr>'
  const cells = tiles.map(t => tileTd(t.file, t.alt, t.title, t.blurb, t.url, base)).join('\n                    <td class="tile-spacer" width="16" style="font-size:0; line-height:0;">&nbsp;</td>\n')
  return `            <tr>
              <td class="pad-body" style="padding:40px 48px 12px 48px;">
                <p style="margin:0 0 6px 0; padding:0; text-align:center; font-family:Helvetica, Arial, sans-serif; font-size:11px; line-height:14px; letter-spacing:0.22em; text-transform:uppercase; font-weight:700; color:#d9a441;">Mens du venter</p>
                <p style="margin:0 0 24px 0; padding:0; text-align:center; font-family:Georgia, 'Times New Roman', Times, serif; font-size:22px; line-height:28px; font-weight:400; color:#1a1a1a;">${escapeHtml(title)}</p>
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                  <tr>
${cells}
                  </tr>
                </table>
              </td>
            </tr>`
}

function socialBlock(base: string) {
  const items = [
    ['https://www.instagram.com/panettinorge/', 'icon-instagram.png', 'Instagram'],
    ['https://www.tiktok.com/@panettinordics', 'icon-tiktok.png', 'TikTok'],
  ]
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

export function bringTrackingUrl(number: string) {
  return `https://tracking.bring.com/tracking/${encodeURIComponent(number)}`
}

export function renderPremiumTrackingEmail(input: {
  lines: PremiumLine[]
  orderNumber: string
  orderTotal: number
  orderDate: Date
  address: string[]
  firstName: string | null
  parcels: string[]
  assetBase?: string
}) {
  const carrier = 'Bring'
  const parcels = input.parcels.length ? input.parcels : []
  const n = Math.max(parcels.length, 1)
  const { variant, ctx } = selectVariant(input.lines)
  const bought = input.lines.filter(l => l.net > 0).map(l => resolveLine(l)?.sku).filter((s): s is string => Boolean(s))
  const copy = copyFor(variant, ctx, carrier, parcels.length || 1, bought)
  const base = input.assetBase ?? trackingAssetBase()
  const first = (input.firstName ?? '').trim()
  const subject = `Pakken din er på vei! (ordre #${input.orderNumber})`
  const label = n > 1 ? 'Sporingsnumre (flere pakker)' : 'Sporingsnummer'
  const trackNumbers = n > 1
    ? parcels.map(p => `<a href="${escapeHtml(bringTrackingUrl(p))}" target="_blank" style="color:#1a1a1a; text-decoration:none;">${escapeHtml(p)}</a>`).join('<br>')
    : escapeHtml(parcels[0] ?? '')
  const address = input.address.map(line => escapeHtml(line)).join('<br>\n                  ')
  const html = fill(TRACKING_EMAIL_TEMPLATE, {
    lang: 'nb', subject: escapeHtml(subject), preheader: escapeHtml(`${copy.headline}. Spor pakken – ${carrier}.`),
    greeting: first ? `Hei ${escapeHtml(first)},` : 'Hei,', intro: escapeHtml(copy.intro), eyebrow: escapeHtml(copy.eyebrow),
    headline: escapeHtml(copy.headline), status_line: escapeHtml(STATUS), hero_block: heroBlock(copy.hero, base),
    track_url: escapeHtml(bringTrackingUrl(parcels[0] ?? '')), track_numbers: trackNumbers, track_label: label,
    carrier, carrier_label: 'Transportør', order_number: escapeHtml(input.orderNumber), order_date: escapeHtml(osloDate(input.orderDate)),
    address, order_table: orderTable(input.lines, input.orderTotal, base),
    tiles_section: tilesSection(copy.tilesTitle, copy.tiles, base), ASSET_BASE: base,
    steps_alt: 'Bestilt, pakket, sendt. Levert gjenstår.', btn_label: 'Spor pakken', your_order: 'Din ordre',
    addr_label: 'Leveringsadresse', order_no_label: 'Ordrenr.', help: 'Spørsmål? Svar på denne e-posten eller kontakt oss på',
    tr0: '5 år', tr1: 'Garanti', tr2: '60&nbsp;000+', tr3: 'Pizzaovner solgt', tr4: 'Italiensk', tr5: 'Design',
    brand: 'Panetti', tag: 'Italiensk design', mail: 'post@panetti.no',
    mail_link: ' <a href="mailto:post@panetti.no" style="color:#ff4500; text-decoration:none; font-weight:700;">post@panetti.no</a>',
    footer_mail: '<a href="mailto:post@panetti.no" style="color:#d9a441; text-decoration:none;">post@panetti.no</a>',
    site: 'https://panetti.no', site_host: 'panetti.no',
    header_bg: '#000000', footer_bg: '#000000',
    logo: 'logo-white.png', logo_sm: 'logo-white-sm.png', logo_w: '180', logo_h: '91', logo_sm_h: '50',
    social: socialBlock(base), btn: '#ff4500', btn_dark: '#e63200', btn_text: '#ffffff', accent: '#d9a441',
    step0: 'Bestilt', step1: 'Pakket', step2: 'Sendt', step3: 'Levert',
  })
  const text = [
    subject, '', copy.headline, '', first ? `Hei ${first},` : 'Hei,', '', copy.intro, '',
    `${label}: ${parcels.join(', ')}`,
    ...parcels.map(p => `Spor pakken: ${bringTrackingUrl(p)}`),
    `Transportør: ${carrier}`, STATUS, '',
    `Ordrenr. ${input.orderNumber} - ${osloDate(input.orderDate)}`,
    ...input.lines.map(l => `${l.qty} x ${l.name}  ${l.gross ? moneyText(l.gross * l.qty) : 'Inkludert'}`),
    `Totalt: ${moneyText(input.orderTotal)}`, '',
    ...input.address, '',
    'Spørsmål? Svar på denne e-posten eller kontakt oss på post@panetti.no',
    'Panetti - Italiensk design | https://panetti.no', '',
  ].join('\n')
  return { subject, text, html, variant: variant as VariantId }
}
