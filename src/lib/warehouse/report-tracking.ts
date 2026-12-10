/** Postmark prepends its SPF result to the headers on the authenticated inbound webhook. */
export function trustedReportSender(body: { FromFull?: { Email?: unknown }; Headers?: unknown }) {
  const expected = (process.env.WAREHOUSE_SENDER?.trim() || 'noreply@selected3pl.se').toLowerCase()
  if (typeof body.FromFull?.Email !== 'string' || body.FromFull.Email.trim().toLowerCase() !== expected) return false
  if (!Array.isArray(body.Headers)) return false
  const spf = body.Headers.find(h => typeof h?.Name === 'string' && h.Name.toLowerCase() === 'received-spf')?.Value
  if (typeof spf !== 'string' || !/^pass\s/i.test(spf) || !/\breceiver=p-pm-inbound[\w.-]*(?:;|\s|$)/i.test(spf)) return false
  return /\benvelope-from="?([^";\s]+)/i.exec(spf)?.[1].toLowerCase() === expected
}

/** Customer tracking mail is queued only for a fresh LTAS end-of-day file whose SPF result is a pass. */
export function queuesCustomerTracking(filename: string, body: { FromFull?: { Email?: unknown }; Headers?: unknown }, receivedAt = new Date()) {
  return isRecentWarehouseReport(filename, receivedAt) && trustedReportSender(body)
}

export function isRecentWarehouseReport(filename: string, receivedAt = new Date()) {
  const date = /^LTAS_EoD_Exp_Report_(\d{4}-\d{2}-\d{2})_\d{2}-\d{2}\.xlsx$/i.exec(filename)?.[1]
  if (!date) return false
  const age = receivedAt.getTime() - Date.parse(date + 'T00:00:00Z')
  return age >= -86400000 && age < 3 * 86400000
}

export type ReportParcel = { piece: string; consignment: string }

export function reportGroups(rows: Record<string, string>[]) {
  const groups = new Map<string, ReportParcel[]>()
  for (const row of rows) {
    const reference = row.Order?.trim()
    if (!reference || !/^LEDTEK-\d{1,32}$/i.test(reference)) continue
    const key = reference.toUpperCase()
    const parcels = groups.get(key) ?? []
    parcels.push({ piece: row.KolliID?.trim() ?? '', consignment: row.Sändningsref?.trim() ?? '' })
    groups.set(key, parcels)
  }
  return Array.from(groups, ([reference, parcels]) => ({ reference, parcels }))
}

type MatchedOrder = { id: string; number: string; shop: { wooUrl: string | null } }
type Link = { trackingNumber: string; consignmentId: string | null; order: MatchedOrder | null;
  dismissedAt: Date | null; collectedAt: Date | null; availableAt: Date | null }

export function matchedOrder(parcels: ReportParcel[], links: Link[]): MatchedOrder | null {
  let order: MatchedOrder | null = null
  let moving = false
  for (const { piece, consignment } of parcels) {
    if (!/^\d+$/.test(piece)) return null
    // A sibling sharing a consignment cannot prove that THIS piece has a match.
    const matches = links.filter(l => l.trackingNumber === piece || (consignment && l.trackingNumber === consignment))
    if (!matches.length) return null
    for (const link of matches) {
      if (link.dismissedAt || !link.order || (order && order.id !== link.order.id)) return null
      order = link.order
      if (!link.collectedAt && !link.availableAt) moving = true
    }
  }
  if (links.some(l => l.order && order && l.order.id !== order.id)) return null
  return moving ? order : null
}
