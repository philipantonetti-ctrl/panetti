import { timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'
import { loadInventory, type InventoryRow } from '@/lib/inventory/load'
import { reorderTips } from '@/lib/inventory/reorder'

const NO_STORE = { 'Cache-Control': 'private, no-store' }

/**
 * Live stock for a machine, not a browser.
 *
 * The weekly stock-forecasting routine has no session cookie. It presents
 * SYNC_API_KEY as a bearer token instead, the same arrangement the scheduled
 * sync uses with CRON_SECRET. Nothing is read until that check passes.
 */
export const dynamic = 'force-dynamic'

/**
 * Constant-time check of `Authorization: Bearer <token>` against SYNC_API_KEY.
 *
 * Unset key, missing header, and a wrong token all refuse the same way, so a
 * caller cannot tell which of those it hit. Length is compared first because
 * timingSafeEqual throws on a mismatch, which would turn a bad token into a 500.
 */
function authorised(req: Request): boolean {
  const expected = process.env.SYNC_API_KEY
  if (!expected) return false

  const header = req.headers.get('authorization') ?? ''
  const prefix = 'Bearer '
  if (!header.startsWith(prefix)) return false

  const given = Buffer.from(header.slice(prefix.length))
  const want = Buffer.from(expected)
  if (given.length !== want.length) return false
  return timingSafeEqual(given, want)
}

const iso = (d: Date | null | undefined): string | null => d?.toISOString() ?? null

/** Dates become ISO strings so a forecasting job can parse the payload as JSON. */
function serialiseRow(r: InventoryRow) {
  return {
    ...r,
    stock: {
      ...r.stock,
      byShop: r.stock.byShop.map((s) => ({
        ...s,
        updatedAt: iso(s.updatedAt),
      })),
      visma: r.stock.visma
        ? { ...r.stock.visma, measuredAt: iso(r.stock.visma.measuredAt) }
        : null,
    },
    forecast: {
      ...r.forecast,
      runsOutOn: iso(r.forecast.runsOutOn),
      orderBy: iso(r.forecast.orderBy),
      gap: r.forecast.gap
        ? { from: iso(r.forecast.gap.from), until: iso(r.forecast.gap.until) }
        : null,
      overdueArrivals: r.forecast.overdueArrivals
        ? {
            quantity: r.forecast.overdueArrivals.quantity,
            since: iso(r.forecast.overdueArrivals.since),
          }
        : null,
    },
    supply: {
      ...r.supply,
      arrivals: r.supply.arrivals.map((a) => ({
        quantity: a.quantity,
        eta: iso(a.eta),
      })),
    },
  }
}

function missingLeadTimes(row: InventoryRow): boolean {
  return row.supply.productionDays === null || row.supply.deliveryDays === null
}

export async function GET(req: Request) {
  if (!authorised(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE })
  }

  try {
    const today = new Date()
    const { rows, unusable } = await loadInventory(today)
    const tips = reorderTips(rows, today)

    return NextResponse.json(
      {
        generatedAt: today.toISOString(),
        summary: {
          totalSkus: rows.length,
          needingReorderWithin30Days: tips.length,
          outOfStock: rows.filter((r) => r.stock.quantity !== null && r.stock.quantity <= 0).length,
          missingLeadTimes: rows.filter(missingLeadTimes).length,
        },
        reorderTips: tips.map((t) => ({
          ...t,
          orderBy: t.orderBy.toISOString(),
        })),
        items: rows.map(serialiseRow),
        excluded: unusable,
        missingLeadTimes: rows.filter(missingLeadTimes).map((r) => r.sku),
      },
      { headers: NO_STORE },
    )
  } catch (e) {
    console.error(e)
    return NextResponse.json(
      { error: 'Could not load inventory report' },
      { status: 500, headers: NO_STORE },
    )
  }
}
