/**
 * DHL rows in the Selected 3PL end-of-day workbook.
 *
 * Bring rows are a bag of long numbers: Bring is asked, and the recipient
 * email links the parcel. A DHL row names the shop order ("Panetti.de Order
 * #15537"), says DHL in Levsätt, or is a 4733… piece on a delivery-way code
 * such as 342_NO without Bring's 733… consignment. Those numbers must not be
 * sent to Bring. The real 18 Aug report's Bring rows are 3733… pieces with a
 * 733… consignment, so they stay on the Bring path.
 */
import { db } from '../db'
import { matchByEmail } from '../bring/match'
import { carrierForShop } from './shop-carrier'

const ORDER_REF = /\b([A-Za-z]+)\.(de|se|dk|fi|no)\b[^\d]*(\d+)/i
const EMAIL = /^[^\s,;@<>]+@[^\s,;@<>]+\.[^\s,;@<>]+$/
/** Bring's consignment on the EoD file: 17 digits starting 733. */
const BRING_CONSIGNMENT = /^733\d{14}$/
/** Warehouse delivery-way codes. Norway's, 342_NO, is the one on the real report. */
const DELIVERY_WAY = /^\d{2,4}_[A-Z]{2}$/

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
    const piece = digits(header(row, 'kolliid') || row.KolliID)
    const consignment = digits(header(row, 'sändningsref') || header(row, 'sandningsref'))
    const dhlShop = Boolean(site && carrierForShop(site) === 'DHL')
    const dhlService = /dhl/i.test(service)
    // 4733… is printed for DHL pieces. The same shape has also appeared on
    // Bring labels, so the prefix counts only with a delivery-way code and
    // without Bring's 733… consignment. A row that names a Bring shop stays
    // on Bring even then.
    const bringShop = Boolean(site && carrierForShop(site) === 'BRING')
    const dhlPiece = piece.startsWith('4733') && piece.length === 18
      && DELIVERY_WAY.test(service)
      && !BRING_CONSIGNMENT.test(consignment)
      && !bringShop
    if (!dhlShop && !dhlService && !dhlPiece) continue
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

/** Shop-order rows the LEDTEK grouping skips ("Panetti.de Order #15537"), so the tracking cron still sends. */
export function dhlReportGroups(parcels: EodDhlParcel[]) {
  const groups = new Map<string, { piece: string; consignment: string }[]>()
  for (const parcel of parcels) {
    if (!parcel.site || !parcel.orderNumber) continue
    const key = `${parcel.site}#${parcel.orderNumber}`
    const list = groups.get(key) ?? []
    list.push({ piece: parcel.trackingNumber, consignment: '' })
    groups.set(key, list)
  }
  return [...groups.entries()].map(([reference, groupParcels]) => ({ reference, parcels: groupParcels }))
}

function shopHost(wooUrl: string | null) {
  if (!wooUrl) return null
  try { return new URL(wooUrl).hostname.replace(/^www\./, '') } catch { return null }
}

export async function linkEodDhlParcels(parcels: EodDhlParcel[], now: Date) {
  let linked = 0
  const unmatched: { orderNumber: string; trackingNumber: string; reason: string }[] = []
  // One read for the whole file. This used to ask for every delivery-tracked
  // shop, and then for that shop's order, once per parcel.
  const needsShop = parcels.some(p => p.site && p.orderNumber)
  const shops = needsShop
    ? await db.shop.findMany({
        where: { deliveryTrackingFrom: { not: null }, wooUrl: { not: null } },
        select: { id: true, wooUrl: true },
      })
    : []
  const shopsFor = (site: string) => shops.filter(s => shopHost(s.wooUrl) === site)
  const wanted: { shopId: string; number: string }[] = []
  const seenPair = new Set<string>()
  for (const parcel of parcels) {
    if (!parcel.site || !parcel.orderNumber) continue
    const match = shopsFor(parcel.site)
    if (match.length !== 1) continue
    const key = `${match[0].id}\0${parcel.orderNumber}`
    if (seenPair.has(key)) continue
    seenPair.add(key)
    wanted.push({ shopId: match[0].id, number: parcel.orderNumber })
  }
  const found = wanted.length
    ? await db.order.findMany({
        where: { OR: wanted.map(w => ({ shopId: w.shopId, number: w.number })) },
        select: { id: true, shopId: true, number: true },
      })
    : []
  const ordersFor = (shopId: string, number: string) =>
    found.filter(o => o.shopId === shopId && o.number === number)

  for (const parcel of parcels) {
    let orderId: string | null = null
    let source: 'EOD_ORDER' | 'EOD_EMAIL' | null = null
    let reason = 'DHL row did not match an order number or a customer email'
    if (parcel.site && parcel.orderNumber) {
      const shop = shopsFor(parcel.site)
      if (shop.length === 1) {
        const orders = ordersFor(shop[0].id, parcel.orderNumber)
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
