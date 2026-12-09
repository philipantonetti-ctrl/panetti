import { z } from 'zod'
import { db } from '../db'
import { carrierForShop } from './shop-carrier'
import { matchedOrder } from './report-tracking'
import { sendTracking, TrackingDeliveryError } from './send-tracking'

const parcelList = z.array(z.object({ piece: z.string(), consignment: z.string() })).min(1)
const MINUTE = 60000
const WEEK = 7 * 24 * 60 * MINUTE

async function processReference(job: { parcels: unknown; reference: string; createdAt: Date }) {
  if (Date.now() - job.createdAt.getTime() >= WEEK) return { result: 'Expired before sending', retry: false }
  const parcels = parcelList.parse(job.parcels)
  const numbers = [...new Set(parcels.flatMap(p => [p.piece, p.consignment]).filter(Boolean))]
  const links = await db.shipment.findMany({
    where: { OR: [{ trackingNumber: { in: numbers } }, { consignmentId: { in: numbers } }] },
    select: { trackingNumber: true, consignmentId: true, dismissedAt: true, availableAt: true, collectedAt: true,
      order: { select: { id: true, number: true, shop: { select: { wooUrl: true } } } } },
  })
  const order = matchedOrder(parcels, links)
  if (!order?.shop.wooUrl) return { result: 'Waiting for a single matching order in transit', retry: true }
  const shop = new URL(order.shop.wooUrl).hostname.replace(/^www\./, '')
  const carrier = carrierForShop(shop)
  if (!carrier) return { result: 'No automatic carrier for this webshop', retry: false }
  const sent = await sendTracking({ shop, carrier, orderNumber: order.number, reference: job.reference }, false, undefined, order.id)
  return { result: sent.status, retry: false }
}

/** Claim before doing network I/O. A stopped worker leaves a recoverable lease.
 * The order reservation in sendTracking also protects against repeat files and
 * manual sends, including a timeout after Postmark accepted the message. */
export async function processReportMail(deadline: number) {
  const jobs = await db.reportTrackingEmail.findMany({
    where: { nextAttemptAt: { lte: new Date() } },
    orderBy: [{ nextAttemptAt: 'asc' }, { id: 'asc' }], take: 100,
  })
  let sent = 0, processed = 0
  for (const job of jobs) {
    if (Date.now() >= deadline) break
    const lease = new Date(Date.now() + 5 * MINUTE)
    const claimed = await db.reportTrackingEmail.updateMany({
      where: { id: job.id, nextAttemptAt: job.nextAttemptAt }, data: { nextAttemptAt: lease },
    })
    if (!claimed.count) continue
    let outcome
    try {
      outcome = await processReference(job)
    } catch (error) {
      outcome = { result: error instanceof TrackingDeliveryError ? error.message : 'Could not process the reference', retry: true }
      if (!(error instanceof TrackingDeliveryError)) console.error('Warehouse tracking job failed', job.id, error)
    }
    await db.reportTrackingEmail.updateMany({
      where: { id: job.id, nextAttemptAt: lease },
      data: { result: outcome.result, nextAttemptAt: outcome.retry ? new Date(Date.now() + 30 * MINUTE) : null },
    })
    processed++
    if (outcome.result === 'sent') sent++
  }
  return { processed, sent }
}
