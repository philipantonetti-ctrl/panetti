import { Prisma } from '@prisma/client'
import { db } from '../db'
import { brandOf, firstNameOf } from '../delivery/pickup-reminder-text'
import { senderFor } from '../delivery/pickup-reminders'
import { PostmarkError, sendEmail } from '../email/send'
import { EXCLUDED_STATUSES } from '../metrics/types'
import { decideTrackingEmail, type GateDecision } from './tracking-gates'
import { trackingEmail, type TrackingDelivery } from './tracking-mail'
import { renderShopTrackingEmail } from './tracking-mail-shop'
import { unitGrossFromNet } from './tracking-mail-premium'
import { trackingOrderDetails } from './tracking-order-details'
import { trackingShop } from './tracking-shops'

export class TrackingDeliveryError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

const PANETTI_REPLY = 'post@panetti.no'

function bareAddress(from: string | null) {
  if (!from) return null
  const wrapped = from.match(/<([^>]+)>/)
  return (wrapped ? wrapped[1] : from).trim() || null
}

/** Same-length parcel numbers sort numerically; a shorter one is the smaller id. */
export function lowestParcel(numbers: string[]) {
  const digits = [...new Set(numbers.filter(n => /^\d+$/.test(n)))]
  digits.sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))
  return digits[0] ?? null
}

function gateResult(decision: Exclude<GateDecision, { action: 'send' }>, reason?: string) {
  if (decision.action === 'skip') return { status: 'skipped' as const, reason: decision.reason }
  if (decision.action === 'wait') return { status: 'waiting' as const, reason: decision.reason, until: decision.until }
  return { status: 'dry-run' as const, reason: reason ?? 'would send' }
}

export async function sendTracking(delivery: TrackingDelivery, preview = false, expectedRecipient?: string, expectedOrderId?: string, now = new Date()) {
  const shops = await db.shop.findMany({
    where: { active: true, wooUrl: { not: null } },
    select: { id: true, name: true, wooUrl: true, wooKey: true, wooSecret: true, reminderSenderEmail: true, timezone: true,
      mailboxes: { where: { active: true }, orderBy: { createdAt: 'asc' }, take: 1, select: { address: true } } },
  })
  const matches = shops.filter(s => {
    try { return new URL(s.wooUrl!).hostname.replace(/^www\./, '') === delivery.shop } catch { return false }
  })
  if (matches.length !== 1) throw new TrackingDeliveryError('Expected one active shop with that domain', 409)
  const shop = matches[0]
  const orders = await db.order.findMany({
    where: { shopId: shop.id, number: delivery.orderNumber, b2bCustomerId: null },
    take: 2, select: { id: true, customerName: true, customerEmail: true, status: true, externalId: true, number: true, total: true, placedAt: true, currency: true,
      items: { orderBy: { id: 'asc' }, select: { name: true, quantity: true, sku: true, lineNetTotal: true, product: { select: { imageUrl: true, externalId: true } } } },
      shipments: { where: { dismissedAt: null }, select: { handedInAt: true, collectedAt: true, availableAt: true, createdAt: true, trackingNumber: true } } },
  })
  if (orders.length !== 1) throw new TrackingDeliveryError('Expected one matching webshop order', 409)
  const order = orders[0]
  if (expectedOrderId && order.id !== expectedOrderId) throw new TrackingDeliveryError('The linked order changed', 409)
  const eligible = { status: { notIn: [...EXCLUDED_STATUSES] } }
  if ((EXCLUDED_STATUSES as readonly string[]).includes(order.status)) throw new TrackingDeliveryError('This order is ineligible for a tracking email', 409)
  const to = order.customerEmail?.trim()
  if (!to || !/^[^\s,;@<>]+@[^\s,;@<>]+\.[^\s,;@<>]+$/.test(to)) throw new TrackingDeliveryError('This order has no usable customer email', 409)
  if (expectedRecipient !== undefined && expectedRecipient !== to) throw new TrackingDeliveryError('Customer email changed. Preview the order again.', 409)
  const panetti = /^panetti\.(no|se|dk|fi|de|com)$/.test(delivery.shop)
  const profile = trackingShop(delivery.shop)
  const linked = order.shipments.map(s => s.trackingNumber)
  const parcels = lowestParcel([...linked, ...(delivery.parcels ?? [])])
    ? [...new Set([...linked, ...(delivery.parcels ?? [])].filter(n => /^\d+$/.test(n)))].sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))
    : (delivery.parcels?.length ? delivery.parcels : [delivery.reference])
  const mailReference = lowestParcel(parcels) ?? delivery.reference
  const lines = order.items.map(item => ({
    sku: item.sku, productId: item.product.externalId, name: item.name, qty: item.quantity,
    net: item.lineNetTotal / 100, gross: unitGrossFromNet(item.lineNetTotal, item.quantity, profile?.vat),
  }))
  const details = panetti ? await trackingOrderDetails(order, shop) : undefined
  // panetti.no on Bring keeps the approved letter. Every other known shop gets its own language.
  const approved = profile?.domain === 'panetti.no' && delivery.carrier === 'BRING'
  // A known shop sends from its Gorgias address. A pickup-reminder mailbox must not replace it.
  // panetti.no keeps the unquoted display name production already sends.
  const fromAddress = profile?.domain === 'panetti.no'
    ? `Panetti <${profile.contact}>`
    : profile?.contact ? `"${profile.brandName}" <${profile.contact}>` : senderFor(shop)
  const replyTo = bareAddress(fromAddress) ?? undefined
  const email = approved || !profile ? trackingEmail({
    ...delivery, reference: mailReference, parcels, name: order.customerName, brand: brandOf(shop.name),
    english: !delivery.shop.endsWith('.no'), panetti, details,
    lines, orderDate: order.placedAt, orderTotal: order.total / 100, address: details?.address,
    support: shop.mailboxes[0]?.address ?? (delivery.shop === 'panetti.no' ? PANETTI_REPLY : undefined),
  }) : renderShopTrackingEmail({
    shop: profile, carrier: delivery.carrier, lines, orderNumber: delivery.orderNumber,
    orderTotal: order.total / 100, orderDate: order.placedAt, address: details?.address ?? [],
    firstName: firstNameOf(order.customerName), parcels, contact: replyTo ?? profile.contact, timeZone: shop.timezone ?? undefined,
  })
  if (preview) return { status: 'preview' as const, to, ...email }
  // A preview is the operator looking. Everything below is a customer send, and every gate applies.
  const decision = decideTrackingEmail({
    shop: delivery.shop, now, timeZone: shop.timezone, shipments: order.shipments,
  })
  if (decision.action === 'dry-run') {
    const reason = `would send to order ${order.number} (${email.variant ?? 'plain'}, ${parcels.join(',')}, ${to})`
    console.info(reason)
    return { status: 'dry-run' as const, reason }
  }
  if (decision.action !== 'send') return gateResult(decision)
  // The From address is the shop's confirmed Gorgias inbox, so a reply lands there.
  const from = fromAddress
  if (!from || !process.env.POSTMARK_SERVER_TOKEN) throw new TrackingDeliveryError('Tracking email sender is not configured', 503)

  const identity = { trackingMailReference: mailReference, trackingMailCarrier: delivery.carrier }
  let claimed
  try {
    claimed = await db.order.updateMany({
      where: { id: order.id, ...eligible, customerEmail: order.customerEmail, trackingMailClaimedAt: null, trackingMailSentAt: null,
        OR: [{ trackingMailReference: null }, identity] },
      data: { ...identity, trackingMailClaimedAt: new Date() },
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      throw new TrackingDeliveryError('This reference already belongs to another order', 409)
    throw error
  }
  if (!claimed.count) {
    const existing = await db.order.findUnique({ where: { id: order.id },
      select: { trackingMailReference: true, trackingMailCarrier: true, trackingMailSentAt: true } })
    if (existing?.trackingMailSentAt && existing.trackingMailReference === mailReference && existing.trackingMailCarrier === delivery.carrier)
      return { status: 'already-sent' as const }
    throw new TrackingDeliveryError('Order changed or tracking email already reserved. Check Postmark activity before retrying.', 409)
  }
  try {
    await sendEmail(to, email.subject, email.text, { from, html: email.html, replyTo })
  } catch (error) {
    if (error instanceof PostmarkError && error.status >= 400 && error.status < 500) {
      await db.order.update({ where: { id: order.id }, data: { trackingMailClaimedAt: null } })
      throw new TrackingDeliveryError('Postmark refused the tracking email. Check sender and recipient before retrying.', 502)
    }
    throw new TrackingDeliveryError('Delivery is unconfirmed. Check Postmark activity before retrying.', 502)
  }
  await db.order.update({ where: { id: order.id }, data: { trackingMailSentAt: new Date() } })
  return { status: 'sent' as const }
}
