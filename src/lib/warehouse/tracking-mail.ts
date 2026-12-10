import { SaxesParser } from 'saxes'
import { firstNameOf } from '../delivery/pickup-reminder-text'
import { carrierForShop, type TrackingCarrier } from './shop-carrier'
import { escapeHtml, renderPanettiEmail, type TrackingOrderDetails } from './panetti-email'
import { renderPremiumTrackingEmail, type PremiumLine } from './tracking-mail-premium'

export type TrackingDelivery = {
  shop: string
  orderNumber: string
  reference: string
  carrier: TrackingCarrier
  /** Piece numbers already linked. The lowest one is the sent-marker when the caller has them. */
  parcels?: string[]
}
export class TrackingInputError extends Error {}

// Names inside NYCE's CustomerOrderDeliveryCustomProperty records. These can
// be mapped to the warehouse's export without treating a warehouse number or
// the first package ID as a webshop identity.
export function readTrackingDelivery(xml: string): TrackingDelivery {
  const parser = new SaxesParser({ xmlns: true })
  const path: string[] = []
  const delivery = 'NYCE.LOGIC/Data/CustomerOrderDelivery'
  const property = delivery + '/CustomProperties/CustomerOrderDeliveryCustomProperty'
  const values = new Map<string, Set<string>>()
  let name = '', value = '', content = '', deliveries = 0, orders = 0
  parser.on('doctype', () => { throw new TrackingInputError('Document types are not supported') })
  parser.on('opentag', tag => {
    path.push(tag.local)
    if (path.length > 64) throw new TrackingInputError('XML nesting is too deep')
    const here = path.join('/')
    if (here === delivery) deliveries++
    if (here === delivery + '/CustomerOrders/CustomerOrder') orders++
    if (here === property) { name = ''; value = '' }
    content = ''
  })
  parser.on('text', text => { content += text })
  parser.on('cdata', text => { content += text })
  parser.on('closetag', () => {
    const here = path.join('/')
    if (here === property + '/Name') name = content.trim().toLowerCase()
    if (here === property + '/Value') value = content.trim()
    if (here === property && name && value) {
      const group = values.get(name) ?? new Set<string>()
      group.add(value)
      values.set(name, group)
    }
    path.pop()
    content = ''
  })
  try { parser.write(xml).close() } catch { throw new TrackingInputError('Invalid S3PL delivery XML') }
  if (deliveries !== 1 || orders !== 1) throw new TrackingInputError('Expected one customer order in one S3PL delivery')
  function field(label: string) {
    const matches = values.get(label.trim().toLowerCase())
    if (matches?.size !== 1) throw new TrackingInputError('Expected one delivery property named ' + label)
    return [...matches][0]
  }
  const shop = field(process.env.S3PL_SHOP_FIELD || 'Webshop').toLowerCase().replace(/^www\./, '')
  const orderNumber = field(process.env.S3PL_ORDER_FIELD || 'Webshop order number')
  const reference = field(process.env.S3PL_REFERENCE_FIELD || 'Tracking reference')
  const carrier = carrierForShop(shop) ?? field(process.env.S3PL_CARRIER_FIELD || 'Carrier').toUpperCase()
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(shop) || !/^[\w.-]{1,100}$/.test(orderNumber)) throw new TrackingInputError('Invalid webshop or order number')
  if (!/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(reference)) throw new TrackingInputError('Invalid order tracking reference')
  if (carrier !== 'DHL' && carrier !== 'BRING') throw new TrackingInputError('Expected Bring or DHL')
  return { shop, orderNumber, reference, carrier }
}

export function trackingEmail(input: Omit<TrackingDelivery, 'shop'> & {
  shop?: string
  name: string | null; brand: string; english?: boolean; panetti?: boolean; details?: TrackingOrderDetails; support?: string
  lines?: PremiumLine[]; orderDate?: Date; orderTotal?: number; address?: string[]
}) {
  const { orderNumber, reference, brand, english } = input
  const carrier = input.carrier === 'BRING' ? 'Bring' : 'DHL'
  // panetti.no gets the approved premium template. Other shops keep the plain letter until their own rollout.
  if ((input.shop === 'panetti.no' || input.panetti) && !english && input.carrier === 'BRING') {
    const parcels = input.parcels?.length ? input.parcels : [reference]
    const address = input.address ?? input.details?.address ?? []
    const mail = renderPremiumTrackingEmail({
      lines: input.lines ?? [], orderNumber, orderTotal: input.orderTotal ?? (input.details ? input.details.total / 100 : 0),
      orderDate: input.orderDate ?? input.details?.date ?? new Date(), address,
      firstName: firstNameOf(input.name), parcels,
    })
    return { subject: mail.subject, text: mail.text, html: mail.html, variant: mail.variant }
  }
  const id = encodeURIComponent(reference)
  // A reference is always a Freight lookup, even if it consists of 18 digits.
  const url = input.carrier === 'BRING' ? `https://tracking.bring.com/tracking/${id}`
    : `https://www.dhl.com/se-en/home/tracking/tracking-freight.html?tracking-id=${id}&submit=1`
  const subject = english ? `Tracking for order #${orderNumber}` : `Sporing for ordre #${orderNumber}`
  const first = firstNameOf(input.name)
  const hello = (english ? 'Hi' : 'Hei') + (first ? ' ' + first : '') + ','
  const intro = english ? `You can now track your order with ${carrier}. If it ships in several parcels, the same link covers them all.`
    : `Du kan nå følge bestillingen din hos ${carrier}. Hvis den sendes i flere pakker, finner du alle via samme lenke.`
  const button = english ? 'Track your order' : 'Spor bestillingen din'
  const ref = (english ? 'Reference' : 'Referanse') + ': ' + reference
  const text = [brand, subject, hello, intro, button + ': ' + url, ref].join('\n\n')
  if (input.panetti) {
    const html = renderPanettiEmail({ english: Boolean(english), number: orderNumber, reference, carrier, url, hello, intro, button,
      details: input.details, support: input.support })
    return { subject, text, html }
  }
  const html = `<!doctype html><html lang="${english ? 'en' : 'nb'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;background:#f5f3ef;font:16px/1.6 Arial,sans-serif;color:#262821">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#fff;border-top:4px solid #324438"><tr><td style="padding:28px">
<p style="margin:0 0 28px;font:bold 25px Georgia,serif;color:#324438">${escapeHtml(brand)}</p>
<h1 style="margin:0 0 20px;font:30px/1.2 Georgia,serif">${escapeHtml(subject)}</h1>
<p>${escapeHtml(hello)}</p><p>${escapeHtml(intro)}</p>
<p style="margin:26px 0 14px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#324438;color:white;border:12px solid #324438;border-left-width:20px;border-right-width:20px;border-radius:5px;text-decoration:none;font-weight:bold">${button}</a></p>
<p style="margin:0;font-size:14px;color:#51594f">${escapeHtml(ref)}</p>
</td></tr></table></td></tr></table></body></html>`
  return { subject, text, html }
}
