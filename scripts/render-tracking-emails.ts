/**
 * Render every shop's tracking email to HTML, and optionally send those
 * previews to one address.
 *
 *   npx tsx scripts/render-tracking-emails.ts
 *   npx tsx scripts/render-tracking-emails.ts --out /tmp/tracking-emails
 *   npx tsx --env-file=.env scripts/render-tracking-emails.ts --send
 *
 * --send delivers only to philip.antonetti@ledendeteknologi.no. It refuses
 * any other recipient. Without --send this script does not send mail.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sendEmail } from '../src/lib/email/send'
import { renderShopTrackingEmail } from '../src/lib/warehouse/tracking-mail-shop'
import { renderPremiumTrackingEmail, type PremiumLine } from '../src/lib/warehouse/tracking-mail-premium'
import { TRACKING_SHOPS, type TrackingShop } from '../src/lib/warehouse/tracking-shops'

const ONLY_RECIPIENT = 'philip.antonetti@ledendeteknologi.no'
const BASE = process.env.TRACKING_EMAIL_ASSET_BASE?.trim() || 'https://panetti.vercel.app/trk/trk-'

const oven: PremiumLine = {
  sku: 'PANPIZPRO', productId: '20532', name: 'Pizzetta Pro', qty: 1, net: 3200, gross: 3999,
}
const chair: PremiumLine = {
  sku: 'MACBL661', productId: '1', name: 'Advanced Comfort', qty: 1, net: 32000, gross: 39999,
}

function render(shop: TrackingShop) {
  const shared = {
    orderNumber: '10842', orderDate: new Date('2026-12-05T12:00:00Z'),
    address: ['Ada Nordmann', 'Storgata 1', '0155 Oslo'], firstName: 'Ada',
    parcels: ['473325380100010001'], assetBase: BASE,
  }
  if (shop.domain === 'panetti.no') {
    return renderPremiumTrackingEmail({ ...shared, lines: [oven], orderTotal: 3999 })
  }
  const lines = shop.brand === 'mazzetti' ? [chair] : [oven]
  return renderShopTrackingEmail({
    ...shared, shop, carrier: shop.carrier, lines, orderTotal: shop.brand === 'mazzetti' ? 39999 : 3999,
  })
}

function arg(name: string) {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1] ?? ''
}

async function main() {
  const send = process.argv.includes('--send')
  const out = arg('--out') || join(process.cwd(), 'tmp', 'tracking-emails')
  mkdirSync(out, { recursive: true })
  const files: string[] = []
  for (const shop of TRACKING_SHOPS) {
    const mail = render(shop)
    const file = join(out, `${shop.domain}.html`)
    writeFileSync(file, mail.html)
    writeFileSync(join(out, `${shop.domain}.txt`), mail.text)
    files.push(file)
    console.log(`${shop.domain}  ${shop.language}  ${shop.carrier}  ${shop.contact ?? '(no published sender)'}  ${mail.subject}`)
  }
  console.log(`Wrote ${files.length} emails to ${out}`)
  if (!send) {
    console.log('No mail sent. Pass --send to deliver these previews to ' + ONLY_RECIPIENT + ' only.')
    return
  }
  const to = arg('--to') || ONLY_RECIPIENT
  if (to.toLowerCase() !== ONLY_RECIPIENT) {
    console.error(`Refusing to send to ${to}. The only allowed recipient is ${ONLY_RECIPIENT}.`)
    process.exitCode = 1
    return
  }
  if (!process.env.POSTMARK_SERVER_TOKEN) {
    console.error('POSTMARK_SERVER_TOKEN is not set. Nothing was sent.')
    process.exitCode = 1
    return
  }
  for (const shop of TRACKING_SHOPS) {
    const mail = render(shop)
    const from = shop.domain === 'panetti.no'
      ? 'Panetti <post@panetti.no>'
      : shop.contact ? `"${shop.brandName}" <${shop.contact}>` : null
    if (!from) {
      console.log(`Skipped ${shop.domain}: no sender address`)
      continue
    }
    await sendEmail(ONLY_RECIPIENT, `[test] ${mail.subject}`, mail.text, { from, html: mail.html, replyTo: shop.contact ?? undefined })
    console.log(`Sent ${shop.domain} to ${ONLY_RECIPIENT}`)
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
