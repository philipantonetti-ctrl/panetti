import { Prisma } from '@prisma/client'
import { db } from '../db'
import { brandOf } from '../delivery/pickup-reminder-text'
import { senderFor } from '../delivery/pickup-reminders'
import { PostmarkError, sendEmail } from '../email/send'
import { EXCLUDED_STATUSES } from '../metrics/types'
import { trackingEmail, type TrackingDelivery } from './tracking-mail'
import { trackingOrderDetails } from './tracking-order-details'

export class TrackingDeliveryError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export async function sendTracking(delivery: TrackingDelivery, preview = false, expectedRecipient?: string, expectedOrderId?: string) {
  const shops = await db.shop.findMany({
    where: { active: true, wooUrl: { not: null } },
    select: { id: true, name: true, wooUrl: true, wooKey: true, wooSecret: true, reminderSenderEmail: true,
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
      items: { orderBy: { id: 'asc' }, select: { name: true, quantity: true, product: { select: { imageUrl: true } } } },
      shipments: { where: { dismissedAt: null }, select: { handedInAt: true, collectedAt: true } } },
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
  const email = trackingEmail({ ...delivery, name: order.customerName, brand: brandOf(shop.name), english: !delivery.shop.endsWith('.no'), panetti,
    details: panetti ? await trackingOrderDetails(order, shop) : undefined,
    support: shop.mailboxes[0]?.address ?? (delivery.shop === 'panetti.no' ? 'post@panetti.no' : undefined) })
  if (preview) return { status: 'preview', to, ...email }
  const from = senderFor(shop)
  if (!from || !process.env.POSTMARK_SERVER_TOKEN) throw new TrackingDeliveryError('Tracking email sender is not configured', 503)

  const identity = { trackingMailReference: delivery.reference, trackingMailCarrier: delivery.carrier }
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
    if (existing?.trackingMailSentAt && existing.trackingMailReference === delivery.reference && existing.trackingMailCarrier === delivery.carrier)
      return { status: 'already-sent' }
    throw new TrackingDeliveryError('Order changed or tracking email already reserved. Check Postmark activity before retrying.', 409)
  }
  try {
    await sendEmail(to, email.subject, email.text, { from, html: email.html })
  } catch (error) {
    if (error instanceof PostmarkError && error.status >= 400 && error.status < 500) {
      await db.order.update({ where: { id: order.id }, data: { trackingMailClaimedAt: null } })
      throw new TrackingDeliveryError('Postmark refused the tracking email. Check sender and recipient before retrying.', 502)
    }
    throw new TrackingDeliveryError('Delivery is unconfirmed. Check Postmark activity before retrying.', 502)
  }
  await db.order.update({ where: { id: order.id }, data: { trackingMailSentAt: new Date() } })
  return { status: 'sent' }
}
