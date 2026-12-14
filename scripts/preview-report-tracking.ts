/**
 * Read-only preview of who the latest stored warehouse report would email.
 *
 * Loads the newest TrackingImport row(s) that still hold an LTAS .xlsx,
 * then runs reportGroups -> matchedOrder -> decideTrackingEmail with
 * TRACKING_EMAIL_DRY_RUN forced on. Prints the recipient count and a short
 * sample with customer emails masked.
 *
 * It never sends email and never writes to the database. The only Prisma
 * calls are findMany.
 *
 * Run from the panetti project root:
 *   npx tsx --env-file=.env scripts/preview-report-tracking.ts
 */
import { PrismaClient } from '@prisma/client'
import { xlsxToRows } from '../src/lib/dhl/sheet'
import { EXCLUDED_STATUSES } from '../src/lib/metrics/types'
import { matchedOrder, reportGroups, type ReportParcel } from '../src/lib/warehouse/report-tracking'
import { decideTrackingEmail } from '../src/lib/warehouse/tracking-gates'

const prisma = new PrismaClient()
const BATCH_MS = 5 * 60_000
const SAMPLE = 8

type LoadedOrder = {
  id: string
  number: string
  status: string
  customerEmail: string | null
  b2bCustomerId: string | null
  trackingMailSentAt: Date | null
  trackingMailClaimedAt: Date | null
  shop: { wooUrl: string | null; timezone: string | null }
  shipments: { createdAt: Date; collectedAt: Date | null; availableAt: Date | null }[]
}

type Recipient = { reference: string; number: string; shop: string; email: string }

function usableEmail(email: string | null) {
  const to = email?.trim() ?? ''
  return /^[^\s,;@<>]+@[^\s,;@<>]+\.[^\s,;@<>]+$/.test(to) ? to : null
}

/** First character of the local part, then the domain. The rest stays hidden. */
function maskEmail(email: string) {
  const at = email.indexOf('@')
  if (at <= 0) return '***'
  return `${email.slice(0, 1)}***${email.slice(at)}`
}

function shopHost(wooUrl: string | null) {
  if (!wooUrl) return null
  try { return new URL(wooUrl).hostname.replace(/^www\./, '') } catch { return null }
}

function bump(counts: Map<string, number>, reason: string) {
  counts.set(reason, (counts.get(reason) ?? 0) + 1)
}

async function main() {
  const live = process.env.TRACKING_EMAIL_DRY_RUN?.trim() || '(unset)'
  console.log(`Live TRACKING_EMAIL_DRY_RUN=${live}. This preview forces dry-run and does not send or write.`)

  const stored = await prisma.trackingImport.findMany({
    where: { file: { not: null }, filename: { contains: 'LTAS', mode: 'insensitive' } },
    orderBy: { receivedAt: 'desc' },
    take: 20,
    select: { id: true, filename: true, receivedAt: true, source: true, file: true },
  })
  const reports = stored.filter(row => row.file && /\.xlsx$/i.test(row.filename.trim()))
  if (!reports.length) {
    console.log('No stored LTAS .xlsx report was found.')
    return
  }
  const newest = reports[0].receivedAt.getTime()
  const batch = reports.filter(row => newest - row.receivedAt.getTime() <= BATCH_MS)

  const env = { ...process.env, TRACKING_EMAIL_DRY_RUN: 'on' }
  const now = new Date()
  const recipients = new Map<string, Recipient>()
  const skipped = new Map<string, number>()
  const seen = new Set<string>()
  let groups = 0
  let matched = 0

  for (const file of batch) {
    if (!file.file) continue
    console.log(`\n${file.filename}`)
    console.log(`  received ${file.receivedAt.toISOString()}  source ${file.source}  import ${file.id}`)
    let rows: Record<string, string>[]
    try {
      rows = xlsxToRows(Buffer.from(file.file))
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unreadable'
      console.log(`  could not read the spreadsheet (${message})`)
      continue
    }
    const grouped = reportGroups(rows)
    groups += grouped.length
    const numbers = [...new Set(grouped.flatMap(group => group.parcels.flatMap(parcel => [parcel.piece, parcel.consignment].filter(Boolean))))]
    const links = numbers.length
      ? await prisma.shipment.findMany({
        where: { OR: [{ trackingNumber: { in: numbers } }, { consignmentId: { in: numbers } }] },
        select: {
          trackingNumber: true, consignmentId: true, dismissedAt: true, availableAt: true, collectedAt: true,
          order: {
            select: {
              id: true, number: true, status: true, customerEmail: true, b2bCustomerId: true,
              trackingMailSentAt: true, trackingMailClaimedAt: true,
              shop: { select: { wooUrl: true, timezone: true } },
              shipments: { where: { dismissedAt: null }, select: { createdAt: true, collectedAt: true, availableAt: true } },
            },
          },
        },
      })
      : []
    const orders = new Map<string, LoadedOrder>()
    for (const link of links) if (link.order) orders.set(link.order.id, link.order)
    let fileMatched = 0
    for (const group of grouped) {
      const hit = classifyGroup(group.reference, group.parcels, links, orders, env, now, recipients, skipped, seen)
      if (hit) fileMatched++
    }
    matched += fileMatched
    console.log(`  ${grouped.length} shipment groups, ${fileMatched} matched an in-transit order`)
  }

  console.log(`\nRecipients: ${recipients.size} unique orders would be emailed`)
  console.log('Matched groups not emailed:')
  const held = [...skipped.entries()].sort((a, b) => b[1] - a[1])
  if (!held.length) console.log('  (none)')
  for (const [reason, count] of held) console.log(`  ${reason}: ${count}`)
  console.log(`Unmatched groups: ${groups - matched}`)

  const sample = [...recipients.values()].slice(0, SAMPLE)
  console.log('\nSample (customer emails masked):')
  if (!sample.length) console.log('  (none)')
  for (const row of sample) console.log(`  ${row.reference}  order ${row.number}  ${row.shop}  ${maskEmail(row.email)}`)
  if (recipients.size > sample.length) console.log(`  … and ${recipients.size - sample.length} more`)
}

function classifyGroup(
  reference: string,
  parcels: ReportParcel[],
  links: { trackingNumber: string; consignmentId: string | null; dismissedAt: Date | null; availableAt: Date | null; collectedAt: Date | null; order: { id: string; number: string; shop: { wooUrl: string | null } } | null }[],
  orders: Map<string, LoadedOrder>,
  env: { [key: string]: string | undefined },
  now: Date,
  recipients: Map<string, Recipient>,
  skipped: Map<string, number>,
  seen: Set<string>,
) {
  // Same lookup processReference uses: only shipments for this group's pieces.
  // The whole file's links would make matchedOrder refuse every row, because
  // it rejects a set that contains two orders.
  const wanted = new Set(parcels.flatMap(parcel => [parcel.piece, parcel.consignment].filter(Boolean)))
  const relevant = links.filter(link => wanted.has(link.trackingNumber) || (link.consignmentId != null && wanted.has(link.consignmentId)))
  const match = matchedOrder(parcels, relevant.map(link => ({
    trackingNumber: link.trackingNumber,
    consignmentId: link.consignmentId,
    dismissedAt: link.dismissedAt,
    availableAt: link.availableAt,
    collectedAt: link.collectedAt,
    order: link.order ? { id: link.order.id, number: link.order.number, shop: { wooUrl: link.order.shop.wooUrl } } : null,
  })))
  if (!match) return false
  const order = orders.get(match.id)
  if (!order) {
    bump(skipped, 'no shop domain')
    return true
  }
  if (seen.has(order.id)) {
    bump(skipped, 'same order as another row')
    return true
  }
  seen.add(order.id)
  const shop = shopHost(order.shop.wooUrl)
  if (!shop) {
    bump(skipped, 'no shop domain')
    return true
  }
  if (order.b2bCustomerId) {
    bump(skipped, 'business order')
    return true
  }
  if ((EXCLUDED_STATUSES as readonly string[]).includes(order.status)) {
    bump(skipped, `order status ${order.status}`)
    return true
  }
  const email = usableEmail(order.customerEmail)
  if (!email) {
    bump(skipped, 'no usable email')
    return true
  }
  const decision = decideTrackingEmail({
    shop, now, shipments: order.shipments, timeZone: order.shop.timezone, env,
  })
  if (decision.action === 'send') throw new Error('dry-run was not forced; refusing to continue')
  if (decision.action !== 'dry-run') {
    bump(skipped, decision.reason)
    return true
  }
  if (order.trackingMailSentAt) {
    bump(skipped, 'already sent')
    return true
  }
  if (order.trackingMailClaimedAt) {
    bump(skipped, 'already reserved')
    return true
  }
  recipients.set(order.id, { reference, number: order.number, shop, email })
  return true
}

main()
  .catch((err) => {
    const message = err instanceof Error ? err.message : String(err)
    console.error(message.replace(/postgres(?:ql)?:\/\/\S+/gi, 'postgresql://***'))
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
