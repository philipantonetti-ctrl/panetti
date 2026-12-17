import { z } from 'zod'
import { db } from '../db'
import { carrierForShop, type TrackingCarrier } from './shop-carrier'
import { matchedOrder } from './report-tracking'
import { sendTracking, TrackingDeliveryError } from './send-tracking'

const parcelList = z.array(z.object({ piece: z.string(), consignment: z.string() })).min(1)
const MINUTE = 60000
const WEEK = 7 * 24 * 60 * MINUTE

/** A dry-run reason names the customer. The log and the cron response must not. */
function redactEmails(text: string) {
  return text.replace(/[^\s<>@,;()]+@[^\s<>@,;()]+\.[^\s<>@,;()]+/gi, '[redacted]')
}

function lowestPiece(pieces: string[]) {
  const digits = [...new Set(pieces.filter(p => /^\d+$/.test(p)))]
  digits.sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))
  return digits
}

/** The carrier that already answered for these pieces, when they agree. */
function carrierOn(parcels: { piece: string; consignment: string }[], links: { trackingNumber: string; carrier?: string | null }[]): TrackingCarrier | null {
  const found = new Set<TrackingCarrier>()
  for (const { piece, consignment } of parcels) {
    for (const link of links) {
      if (link.trackingNumber !== piece && !(consignment && link.trackingNumber === consignment)) continue
      if (link.carrier === 'BRING' || link.carrier === 'DHL') found.add(link.carrier)
    }
  }
  return found.size === 1 ? [...found][0] : null
}

async function processReference(job: { parcels: unknown; reference: string; createdAt: Date }, now: Date) {
  if (Date.now() - job.createdAt.getTime() >= WEEK) return { result: 'Expired before sending', retry: false }
  const parcels = parcelList.parse(job.parcels)
  const numbers = [...new Set(parcels.flatMap(p => [p.piece, p.consignment]).filter(Boolean))]
  const links = await db.shipment.findMany({
    where: { OR: [{ trackingNumber: { in: numbers } }, { consignmentId: { in: numbers } }] },
    select: { trackingNumber: true, consignmentId: true, carrier: true, dismissedAt: true, availableAt: true, collectedAt: true,
      order: { select: { id: true, number: true, shop: { select: { wooUrl: true } } } } },
  })
  const order = matchedOrder(parcels, links)
  if (!order?.shop.wooUrl) return { result: 'Waiting for a single matching order in transit', retry: true }
  const shop = new URL(order.shop.wooUrl).hostname.replace(/^www\./, '')
  const carrier = carrierOn(parcels, links) ?? carrierForShop(shop)
  if (!carrier) return { result: 'No automatic carrier for this webshop', retry: false, nextAttemptAt: undefined as Date | undefined }
  const pieces = lowestPiece(parcels.map(p => p.piece))
  const sent = await sendTracking({
    shop, carrier, orderNumber: order.number, reference: pieces[0] ?? job.reference, parcels: pieces,
  }, false, undefined, order.id, now)
  if (sent.status === 'skipped') return { result: sent.reason, retry: false, nextAttemptAt: undefined as Date | undefined }
  if (sent.status === 'waiting') return { result: sent.reason, retry: true, nextAttemptAt: sent.until }
  if (sent.status === 'dry-run') return { result: sent.reason, retry: true, nextAttemptAt: undefined as Date | undefined }
  return { result: sent.status, retry: false, nextAttemptAt: undefined as Date | undefined }
}

/** Claim before doing network I/O. A stopped worker leaves a recoverable lease.
 * The order reservation in sendTracking also protects against repeat files and
 * manual sends, including a timeout after Postmark accepted the message. */
export async function processReportMail(deadline: number, now = new Date()) {
  const jobs = await db.reportTrackingEmail.findMany({
    where: { nextAttemptAt: { lte: new Date() } },
    orderBy: [{ nextAttemptAt: 'asc' }, { id: 'asc' }], take: 100,
  })
  let sent = 0, processed = 0
  const skipped = new Map<string, number>()
  const noteSkip = (reason: string) => {
    const safe = redactEmails(reason)
    skipped.set(safe, (skipped.get(safe) ?? 0) + 1)
  }
  for (const job of jobs) {
    if (Date.now() >= deadline) break
    const lease = new Date(Date.now() + 5 * MINUTE)
    const claimed = await db.reportTrackingEmail.updateMany({
      where: { id: job.id, nextAttemptAt: job.nextAttemptAt }, data: { nextAttemptAt: lease },
    })
    if (!claimed.count) continue
    let outcome
    try {
      outcome = await processReference(job, now)
    } catch (error) {
      outcome = { result: error instanceof TrackingDeliveryError ? error.message : 'Could not process the reference', retry: true, nextAttemptAt: undefined as Date | undefined }
      if (!(error instanceof TrackingDeliveryError)) console.error('Warehouse tracking job failed', job.id, error)
    }
    await db.reportTrackingEmail.updateMany({
      where: { id: job.id, nextAttemptAt: lease },
      data: { result: outcome.result, nextAttemptAt: outcome.retry ? (outcome.nextAttemptAt ?? new Date(Date.now() + 30 * MINUTE)) : null },
    })
    processed++
    if (outcome.result === 'sent') sent++
    else noteSkip(outcome.result)
  }
  return { processed, sent, skipped: [...skipped].map(([reason, count]) => ({ reason, count })) }
}
