/**
 * DHL rows in the Selected 3PL end-of-day workbook.
 *
 * Bring rows are a bag of long numbers: Bring is asked, and the recipient
 * email links the parcel. A DHL row already names the shop order ("Panetti.de
 * Order #15537") or the customer email. Those numbers must not be sent to
 * Bring. DHL shops stay out of the tracking-email allow-list, so linking a
 * parcel here does not email the customer.
 */
import { db } from '../db'
import { matchByEmail } from '../bring/match'
import { carrierForShop } from './shop-carrier'

const ORDER_REF = /\b([A-Za-z]+)\.(de|se|dk|fi|no)\b[^\d]*(\d+)/i
const EMAIL = /^[^\s,;@<>]+@[^\s,;@<>]+\.[^\s,;@<>]+$/

export type EodDhlParcel = {
  trackingNumber: string
  site: string | null
  orderNumber: string | null
  email: string | null
  name: string | null
}

function digits(value: string | undefined) {
  return (value ?? '').replace(/\D/g, '')
}

function header(row: Record<string, string>, name: string) {
  const key = Object.keys(row).find(h => h.trim().toLowerCase() === name)
  return key ? row[key] : ''
}

/** Rows this file can link without asking Bring, and the long numbers to keep out of the Bring lookup. */
export function eodDhlRows(rows: Record<string, string>[]): { parcels: EodDhlParcel[]; excludedNumbers: string[] } {
  const parcels: EodDhlParcel[] = []
  const excluded = new Set<string>()
  for (const row of rows) {
    const orderCell = (header(row, 'order') || row.Order || '').trim()
    const service = (header(row, 'levsätt') || header(row, 'levsatt') || '').trim()
    const ref = ORDER_REF.exec(orderCell)
    const site = ref ? `${ref[1].toLowerCase()}.${ref[2].toLowerCase()}` : null
    const dhlShop = Boolean(site && carrierForShop(site) === 'DHL')
    const dhlService = /dhl/i.test(service)
    if (!dhlShop && !dhlService) continue
    const piece = digits(header(row, 'kolliid') || row.KolliID)
    const consignment = digits(header(row, 'sändningsref') || header(row, 'sandningsref'))
    const numbers = [piece, consignment].filter(n => n.length >= 15)
    if (!numbers.length) continue
    for (const n of numbers) excluded.add(n)
    const email = Object.values(row).map(v => v.trim()).find(v => EMAIL.test(v)) ?? null
    const name = (header(row, 'namn') || '').trim()
    parcels.push({
      trackingNumber: piece.length >= 15 ? piece : numbers[0],
      site: dhlShop ? site : null,
      orderNumber: dhlShop && ref ? ref[3] : null,
      email: email ? email.toLowerCase() : null,
      name: name || null,
    })
  }
  return { parcels, excludedNumbers: [...excluded] }
}

export async function linkEodDhlParcels(parcels: EodDhlParcel[], now: Date) {
  let linked = 0
  const unmatched: { orderNumber: string; trackingNumber: string; reason: string }[] = []
  for (const parcel of parcels) {
    let orderId: string | null = null
    let source: 'EOD_ORDER' | 'EOD_EMAIL' | null = null
    let reason = 'DHL row did not match an order number or a customer email'
    if (parcel.site && parcel.orderNumber) {
      const shops = await db.shop.findMany({
        where: { deliveryTrackingFrom: { not: null }, wooUrl: { not: null } },
        select: { id: true, wooUrl: true },
      })
      const shop = shops.filter(s => {
        try { return new URL(s.wooUrl!).hostname.replace(/^www\./, '') === parcel.site } catch { return false }
      })
      if (shop.length === 1) {
        const orders = await db.order.findMany({
          where: { shopId: shop[0].id, number: parcel.orderNumber },
          select: { id: true }, take: 2,
        })
        if (orders.length === 1) { orderId = orders[0].id; source = 'EOD_ORDER' }
        else reason = orders.length === 0 ? `No order ${parcel.orderNumber} in ${parcel.site}` : `Order ${parcel.orderNumber} matched ${orders.length} orders`
      } else reason = shop.length === 0 ? `${parcel.site} is not delivery-tracked` : `${parcel.site} matched ${shop.length} shops`
    }
    if (!orderId && parcel.email) {
      const byEmail = await matchByEmail(parcel.email, now, {})
      if (byEmail.orderId !== null) { orderId = byEmail.orderId; source = 'EOD_EMAIL' }
      else if (!parcel.orderNumber) reason = byEmail.reason
    }
    const facts = {
      carrier: 'DHL' as const,
      recipientEmail: parcel.email,
      recipientName: parcel.name,
      identifiedAt: now,
      nextPollAt: now,
    }
    await db.shipment.upsert({
      where: { trackingNumber: parcel.trackingNumber },
      create: {
        trackingNumber: parcel.trackingNumber, ...facts,
        orderId, linkSource: source, unlinkedReason: orderId ? null : reason,
      },
      // A row already linked, by this path or by a person, keeps its order.
      update: { carrier: 'DHL' },
    })
    if (orderId && source) {
      await db.shipment.updateMany({
        where: { trackingNumber: parcel.trackingNumber, orderId: null, dismissedAt: null },
        data: { orderId, linkSource: source, unlinkedReason: null, recipientEmail: parcel.email, recipientName: parcel.name },
      })
      linked++
    } else if (!orderId) {
      unmatched.push({ orderNumber: parcel.orderNumber ?? parcel.email ?? '(dhl)', trackingNumber: parcel.trackingNumber, reason })
    }
  }
  return { linked, unmatched }
}
