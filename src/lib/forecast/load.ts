import { db } from '../db'
import { EXCLUDED_STATUSES } from '../metrics/types'
import { buildRateTable, crossConvert } from '../metrics/fx'
import { loadRates } from '../fx/rates'
import { getSetting } from '../settings'
import { todayInZone, zoneDayEndUtc, zoneDayStartUtc, zonedDayStr } from '../tz'
import { isUsableSku, normaliseSku } from '../inventory/sku'
import { isMarketCountry, shopCountry, type MarketCountry } from '../unit-economics/country'
import {
  allocateByMix,
  daysElapsed,
  daysInMonth,
  expectedMtd,
  forecastPaceOnDay,
  matchesBrand,
  monthKind,
  projectedMonthEnd,
  variance,
  type BrandFilter,
  type CountryFilter,
  type MonthKind,
} from './pace'

export type PaceQuery = {
  year: number
  month: number
  brand: BrandFilter
  country: CountryFilter
  now?: Date
}

export type PaceKpi = { units: number; revenue: number }

export type PaceRow = {
  sku: string
  product: string
  country: string
  monthForecast: number
  expectedMtd: number
  actualMtd: number
  variance: number
  projectedEnd: number
}

export type PaceView = {
  year: number
  month: number
  brand: BrandFilter
  country: CountryFilter
  currency: string
  daysInMonth: number
  daysElapsed: number
  monthKind: MonthKind
  expectedLabel: string
  kpis: {
    monthForecast: PaceKpi
    expectedMtd: PaceKpi
    actualMtd: PaceKpi & { varianceUnits: number; variancePct: number | null; varianceRevenue: number }
    projected: PaceKpi & { vsForecast: 'ahead' | 'on' | 'behind' }
  }
  chart: { day: number; forecastPace: number; actualCumulative: number | null }[]
  rows: PaceRow[]
  planNote: string
}

export type BudgetMonth = {
  month: number
  units: number
  revenue: number | null
  skuCount: number
}

export type BudgetView = {
  year: number
  years: number[]
  currency: string
  months: BudgetMonth[]
  totals: { units: number; revenue: number | null; skuCount: number }
}

type ShopInfo = {
  id: string
  name: string
  currency: string
  country: MarketCountry | null
}

const PLAN_NOTE =
  'The sales plan is stored as units per product, not per country. Country rows split that plan by each product\'s recent sales mix.'

function monthWindow(year: number, month: number, tz: string): { from: Date; to: Date } {
  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const last = daysInMonth(year, month)
  const end = `${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`
  return { from: zoneDayStartUtc(start, tz), to: zoneDayEndUtc(end, tz) }
}

function countryOfOrder(
  shippingCountry: string | null | undefined,
  shop: ShopInfo | undefined,
): string {
  const ship = (shippingCountry ?? '').trim().toUpperCase()
  if (isMarketCountry(ship)) return ship
  return shop?.country ?? (ship || 'Unknown')
}

function add(map: Map<string, number>, key: string, n: number) {
  map.set(key, (map.get(key) ?? 0) + n)
}

/**
 * Average selling price per SKU, in the display currency, from recent paid
 * order lines. Used to put a revenue figure on a plan that only stores units.
 */
function priceBook(
  lines: { sku: string; quantity: number; lineNetTotal: number; currency: string; placedAt: Date }[],
  display: string,
  rates: ReturnType<typeof buildRateTable>,
): Map<string, number> {
  const units = new Map<string, number>()
  const revenue = new Map<string, number>()
  for (const l of lines) {
    if (!isUsableSku(l.sku) || l.quantity <= 0) continue
    const sku = normaliseSku(l.sku)
    add(units, sku, l.quantity)
    add(revenue, sku, crossConvert(l.lineNetTotal, l.currency, display, l.placedAt, rates))
  }
  const prices = new Map<string, number>()
  for (const [sku, qty] of units) {
    if (qty > 0) prices.set(sku, (revenue.get(sku) ?? 0) / qty)
  }
  return prices
}

export async function loadPace(query: PaceQuery): Promise<PaceView> {
  const setting = await getSetting()
  const tz = setting.timezone
  const display = setting.displayCurrency
  const today = todayInZone(tz, query.now ?? new Date())
  const { year, month, brand, country } = query
  const days = daysInMonth(year, month)
  const elapsed = daysElapsed(year, month, today)
  const kind = monthKind(year, month, today)
  const window = monthWindow(year, month, tz)
  const mixFrom = new Date(window.from.getTime() - 365 * 86_400_000)

  const [shops, lines, names, products, monthItems, mixItems, ratesRows] = await Promise.all([
    db.shop.findMany({
      where: { active: true },
      select: { id: true, name: true, currency: true, wooUrl: true },
    }),
    db.salesPlanLine.findMany({
      where: { year, month },
      select: { name: true, units: true },
    }),
    db.salesPlanName.findMany({ select: { name: true, sku: true } }),
    db.product.findMany({
      where: { shop: { active: true } },
      select: { sku: true, name: true, lastPrice: true, shop: { select: { currency: true } } },
    }),
    db.orderItem.findMany({
      where: {
        order: {
          placedAt: { gte: window.from, lte: window.to },
          shop: { active: true },
        },
      },
      select: {
        sku: true,
        name: true,
        quantity: true,
        lineNetTotal: true,
        order: {
          select: {
            placedAt: true,
            status: true,
            currency: true,
            shippingCountry: true,
            shopId: true,
          },
        },
      },
    }),
    db.orderItem.findMany({
      where: {
        order: {
          placedAt: { gte: mixFrom, lt: window.from },
          shop: { active: true },
        },
      },
      select: {
        sku: true,
        quantity: true,
        order: { select: { status: true, shippingCountry: true, shopId: true } },
      },
    }),
    loadRates(),
  ])

  const rates = buildRateTable(ratesRows)
  const shopById = new Map<string, ShopInfo>(
    shops.map((s) => [s.id, { id: s.id, name: s.name, currency: s.currency, country: shopCountry(s) }]),
  )
  const skuOf = new Map(names.map((n) => [n.name, n.sku]))
  const productName = new Map<string, string>()
  const lastPrice = new Map<string, { price: number; currency: string }>()
  for (const p of products) {
    if (!isUsableSku(p.sku)) continue
    const sku = normaliseSku(p.sku)
    if (!productName.has(sku) && p.name.trim()) productName.set(sku, p.name)
    if (!lastPrice.has(sku) && p.lastPrice > 0) lastPrice.set(sku, { price: p.lastPrice, currency: p.shop.currency })
  }

  const paid = (status: string) =>
    !(EXCLUDED_STATUSES as readonly string[]).includes(status.toLowerCase())

  const shopOk = (shop: ShopInfo | undefined) => {
    if (!shop) return false
    if (brand === 'All') return true
    return matchesBrand(shop.name, brand)
  }

  // Plan units per SKU (or unlinked name), after the brand filter.
  const planUnits = new Map<string, { sku: string; product: string; units: number }>()
  for (const line of lines) {
    if (!matchesBrand(line.name, brand)) continue
    const linked = skuOf.get(line.name)
    const sku = linked && isUsableSku(linked) ? normaliseSku(linked) : ''
    const key = sku || `name:${line.name}`
    const prev = planUnits.get(key)
    planUnits.set(key, {
      sku,
      product: (sku && productName.get(sku)) || line.name,
      units: (prev?.units ?? 0) + line.units,
    })
  }

  const mix = new Map<string, Map<string, number>>()
  for (const item of mixItems) {
    if (!paid(item.order.status) || !isUsableSku(item.sku)) continue
    const shop = shopById.get(item.order.shopId)
    if (!shopOk(shop)) continue
    const sku = normaliseSku(item.sku)
    const c = countryOfOrder(item.order.shippingCountry, shop)
    if (!mix.has(sku)) mix.set(sku, new Map())
    add(mix.get(sku)!, c, item.quantity)
  }

  type Actual = { units: number; revenue: number }
  const actuals = new Map<string, Actual>()
  const dayUnits = Array.from({ length: days }, () => 0)
  const priceLines: { sku: string; quantity: number; lineNetTotal: number; currency: string; placedAt: Date }[] = []

  for (const item of monthItems) {
    if (!paid(item.order.status) || !isUsableSku(item.sku)) continue
    const shop = shopById.get(item.order.shopId)
    if (!shopOk(shop)) continue
    const c = countryOfOrder(item.order.shippingCountry, shop)
    if (country !== 'All' && c !== country) continue
    const sku = normaliseSku(item.sku)
    const key = `${sku}|${c}`
    const revenue = crossConvert(item.lineNetTotal, item.order.currency, display, item.order.placedAt, rates)
    const row = actuals.get(key) ?? { units: 0, revenue: 0 }
    row.units += item.quantity
    row.revenue += revenue
    const day = Number(zonedDayStr(item.order.placedAt, tz).slice(8, 10))
    if (day >= 1 && day <= days) {
      dayUnits[day - 1] += item.quantity
    }
    actuals.set(key, row)
    if (!productName.has(sku) && item.name.trim()) productName.set(sku, item.name)
    priceLines.push({
      sku,
      quantity: item.quantity,
      lineNetTotal: item.lineNetTotal,
      currency: item.order.currency,
      placedAt: item.order.placedAt,
    })
  }

  const prices = priceBook(priceLines, display, rates)
  const unitPrice = (sku: string): number => {
    if (prices.has(sku)) return prices.get(sku)!
    const listed = lastPrice.get(sku)
    if (!listed) return 0
    return crossConvert(listed.price, listed.currency, display, today, rates)
  }

  const rows: PaceRow[] = []
  let forecastUnits = 0
  let forecastRevenue = 0

  const splitPlan = (plan: { sku: string; units: number }): Map<string, number> => {
    const mixForSku = plan.sku ? mix.get(plan.sku) ?? new Map<string, number>() : new Map<string, number>()
    // No recent sales to split by: keep the warehouse-wide figure on one row
    // rather than inventing a country share.
    if (mixForSku.size === 0) return new Map([['—', plan.units]])
    return allocateByMix(plan.units, mixForSku)
  }

  const countriesFor = (sku: string, split: Map<string, number>): string[] => {
    if (country !== 'All') return [country]
    const seen = new Set<string>(split.keys())
    for (const key of actuals.keys()) {
      if (sku && key.startsWith(`${sku}|`)) seen.add(key.slice(sku.length + 1))
    }
    return seen.size > 0 ? [...seen].sort() : ['—']
  }

  for (const plan of planUnits.values()) {
    const split = splitPlan(plan)
    for (const c of countriesFor(plan.sku, split)) {
      // A country filter takes that country's slice. With no mix we cannot
      // honestly assign any of the warehouse-wide plan to one country.
      const monthForecast =
        country === 'All' ? (split.get(c) ?? 0) : split.has('—') ? 0 : (split.get(country) ?? 0)
      const actual = plan.sku ? actuals.get(`${plan.sku}|${c}`) : undefined
      const actualMtd = actual?.units ?? 0
      if (monthForecast === 0 && actualMtd === 0) continue
      const expected = expectedMtd(monthForecast, elapsed, days)
      forecastUnits += monthForecast
      forecastRevenue += monthForecast * unitPrice(plan.sku)
      rows.push({
        sku: plan.sku || '—',
        product: plan.product,
        country: c,
        monthForecast,
        expectedMtd: expected,
        actualMtd,
        variance: actualMtd - expected,
        projectedEnd: projectedMonthEnd(actualMtd, elapsed, days, kind),
      })
    }
  }

  // Actuals whose SKU was never in the plan still belong on the page.
  for (const [key, actual] of actuals) {
    const [sku, c] = key.split('|')
    if (rows.some((r) => r.sku === sku && r.country === c)) continue
    const expected = 0
    rows.push({
      sku,
      product: productName.get(sku) ?? sku,
      country: c,
      monthForecast: 0,
      expectedMtd: expected,
      actualMtd: actual.units,
      variance: actual.units - expected,
      projectedEnd: projectedMonthEnd(actual.units, elapsed, days, kind),
    })
  }

  rows.sort((a, b) => b.monthForecast - a.monthForecast || Math.abs(b.variance) - Math.abs(a.variance) || a.sku.localeCompare(b.sku))

  let actualUnits = 0
  let actualRevenue = 0
  for (const a of actuals.values()) {
    actualUnits += a.units
    actualRevenue += a.revenue
  }

  const expectedUnits = expectedMtd(forecastUnits, elapsed, days)
  const expectedRevenue = expectedMtd(forecastRevenue, elapsed, days)
  const projectedUnits = projectedMonthEnd(actualUnits, elapsed, days, kind)
  const projectedRevenue = projectedMonthEnd(actualRevenue, elapsed, days, kind)
  const vs = variance(actualUnits, expectedUnits)

  let running = 0
  const chartDays = kind === 'current' ? elapsed : days
  const chart = Array.from({ length: days }, (_, i) => {
    const day = i + 1
    running += dayUnits[i]
    return {
      day,
      forecastPace: forecastPaceOnDay(forecastUnits, day, days),
      actualCumulative: day <= chartDays && kind !== 'future' ? running : null,
    }
  })

  const expectedLabel =
    kind === 'past'
      ? 'Full month forecast'
      : kind === 'future'
        ? 'Month has not started'
        : `Day ${elapsed} of ${days}`

  return {
    year,
    month,
    brand,
    country,
    currency: display,
    daysInMonth: days,
    daysElapsed: elapsed,
    monthKind: kind,
    expectedLabel,
    kpis: {
      monthForecast: { units: forecastUnits, revenue: Math.round(forecastRevenue) },
      expectedMtd: { units: expectedUnits, revenue: Math.round(expectedRevenue) },
      actualMtd: {
        units: actualUnits,
        revenue: Math.round(actualRevenue),
        varianceUnits: vs.delta,
        variancePct: vs.pct,
        varianceRevenue: Math.round(actualRevenue - expectedRevenue),
      },
      projected: {
        units: projectedUnits,
        revenue: Math.round(projectedRevenue),
        vsForecast: projectedUnits > forecastUnits ? 'ahead' : projectedUnits < forecastUnits ? 'behind' : 'on',
      },
    },
    chart,
    rows,
    planNote: PLAN_NOTE,
  }
}

export async function loadBudget(year: number): Promise<BudgetView> {
  const setting = await getSetting()
  const display = setting.displayCurrency
  const today = todayInZone(setting.timezone)

  const [yearsRows, lines, names, products, recent, ratesRows] = await Promise.all([
    db.salesPlanLine.findMany({ distinct: ['year'], select: { year: true }, orderBy: { year: 'desc' } }),
    db.salesPlanLine.findMany({ where: { year }, select: { month: true, name: true, units: true } }),
    db.salesPlanName.findMany({ select: { name: true, sku: true } }),
    db.product.findMany({
      where: { shop: { active: true } },
      select: { sku: true, lastPrice: true, shop: { select: { currency: true } } },
    }),
    db.orderItem.findMany({
      where: {
        order: {
          placedAt: { gte: new Date(today.getTime() - 90 * 86_400_000) },
          shop: { active: true },
        },
      },
      select: {
        sku: true,
        quantity: true,
        lineNetTotal: true,
        order: { select: { status: true, currency: true, placedAt: true } },
      },
    }),
    loadRates(),
  ])

  const rates = buildRateTable(ratesRows)
  const skuOf = new Map(names.map((n) => [n.name, n.sku]))
  const lastPrice = new Map<string, { price: number; currency: string }>()
  for (const p of products) {
    if (!isUsableSku(p.sku) || p.lastPrice <= 0) continue
    const sku = normaliseSku(p.sku)
    if (!lastPrice.has(sku)) lastPrice.set(sku, { price: p.lastPrice, currency: p.shop.currency })
  }
  const paidRecent = recent.filter(
    (l) => !(EXCLUDED_STATUSES as readonly string[]).includes(l.order.status.toLowerCase()),
  )
  const prices = priceBook(
    paidRecent.map((l) => ({
      sku: l.sku,
      quantity: l.quantity,
      lineNetTotal: l.lineNetTotal,
      currency: l.order.currency,
      placedAt: l.order.placedAt,
    })),
    display,
    rates,
  )
  const unitPrice = (sku: string): number | null => {
    if (prices.has(sku)) return prices.get(sku)!
    const listed = lastPrice.get(sku)
    if (!listed) return null
    return crossConvert(listed.price, listed.currency, display, today, rates)
  }

  const months: BudgetMonth[] = []
  for (let month = 1; month <= 12; month++) {
    const ofMonth = lines.filter((l) => l.month === month)
    const namesInMonth = new Set(ofMonth.map((l) => l.name))
    let units = 0
    let revenue = 0
    let priced = false
    let missing = false
    for (const line of ofMonth) {
      units += line.units
      const linked = skuOf.get(line.name)
      const sku = linked && isUsableSku(linked) ? normaliseSku(linked) : ''
      const price = sku ? unitPrice(sku) : null
      if (price === null) missing = true
      else {
        priced = true
        revenue += line.units * price
      }
    }
    months.push({
      month,
      units,
      revenue: ofMonth.length === 0 ? 0 : priced && !missing ? Math.round(revenue) : priced ? Math.round(revenue) : null,
      skuCount: namesInMonth.size,
    })
  }

  const skuCount = new Set(lines.map((l) => l.name)).size
  const units = months.reduce((s, m) => s + m.units, 0)
  const revenues = months.map((m) => m.revenue)
  const revenue = revenues.every((r) => r !== null) ? revenues.reduce((s, r) => s + (r ?? 0), 0) : null

  const years = [...new Set([...yearsRows.map((y) => y.year), 2026, 2027])].sort((a, b) => b - a)

  return {
    year,
    years,
    currency: display,
    months,
    totals: { units, revenue, skuCount },
  }
}
