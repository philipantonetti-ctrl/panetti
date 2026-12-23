import { eachDay, utcDay } from '../dates'
import { sum } from '../money'
import { daysLeft } from '../inventory/cover'
import { shippingRateOn, type ShippingPoint } from '../inventory/shipping'
import { normaliseSku } from '../inventory/sku'
import { vatPercentFor, type UnitEconomicsSettings } from '../unit-economics/config'
import { landedCogsOf, landedOn } from './costs'
import { entriesIn, fulfillmentOn, type FulfillmentPoint, type ProcessingFeeRule } from './engine'
import { crossConvert } from './fx'
import {
  type CostBook,
  type EngineAdSpend,
  type EngineOrder,
  type EngineShop,
  type RateTable,
} from './types'

export type PeriodKey = '30d' | '90d'

export type UnitShop = EngineShop & { country: string | null }

export type SkuCatalogRow = {
  productId: string
  shopId: string
  sku: string
  name: string
  lastPrice: number
  catalogPrice: number | null
  currency: string
}

export type InventorySnapshot = {
  sku: string
  name: string
  onHand: number | null
  runsOutOn: Date | null
  orderBy: Date | null
  daysLate: number | null
  quantity: number | null
  overdueArrivals: { quantity: number; since: Date } | null
}

export type UnitEconomicsInput = {
  shops: UnitShop[]
  orders: EngineOrder[]
  costs: CostBook
  catalog: SkuCatalogRow[]
  inventory: InventorySnapshot[]
  rates: RateTable
  displayCurrency: string
  from: Date
  to: Date
  today: Date
  settings: UnitEconomicsSettings
  fulfillmentRates?: Map<string, FulfillmentPoint[]>
  shippingRates?: Map<string, ShippingPoint[]>
  processingFee?: ProcessingFeeRule | null
  adSpend?: EngineAdSpend[]
  timezone?: string
  shopTimezones?: Map<string, string>
  /** Daily rows call back into this function; skip the nested day loop. */
  includeDays?: boolean
}

export type SkuEconomics = {
  sku: string
  name: string
  sellingPrice: number | null
  sellingPriceMissing: boolean
  landedCogs: number | null
  costMissing: boolean
  fulfillmentAndFee: number | null
  contribution: number | null
  contributionPct: number | null
  breakEvenRoas: number | null
  maxCac: number | null
  unitsSold: number
}

export type InventoryCashRow = {
  sku: string
  name: string
  onHand: number | null
  landedCogs: number | null
  cashTiedUp: number | null
  daysOfCover: number | null
}

export type UnitAlert = {
  kind: 'reorder' | 'overdue_po'
  sku: string
  name: string
  message: string
}

export type UnitEconomicsKpis = {
  merInclVat: number | null
  merExVat: number | null
  blendedCpo: number | null
  maxCac: number | null
  refundRate: number
  contributionAfterAds: number
  cashTiedUp: number
  orders: number
  adSpend: number
  netRevenue: number
  grossRevenue: number
}

export type DailyUnitRow = {
  date: string
  orders: number
  grossRevenue: number
  netRevenue: number
  adSpend: number
  merInclVat: number | null
  merExVat: number | null
  cpo: number | null
  refundRate: number
  contributionAfterAds: number
}

export type UnitEconomicsResult = {
  displayCurrency: string
  kpis: UnitEconomicsKpis
  days: DailyUnitRow[]
  skus: SkuEconomics[]
  inventory: InventoryCashRow[]
  alerts: UnitAlert[]
  missingCostSkus: number
}

function spendInRange(date: Date, from: Date, to: Date): boolean {
  const d = utcDay(date).getTime()
  return d >= utcDay(from).getTime() && d <= utcDay(to).getTime()
}

function ratio(numer: number, denom: number): number | null {
  if (denom === 0) return null
  return numer / denom
}

function representativeCost(
  sku: string,
  catalog: SkuCatalogRow[],
  costs: CostBook,
  today: Date,
  displayCurrency: string,
  rates: RateTable,
): { landed: number | null; missing: boolean; currency: string | null } {
  const rows = catalog.filter((p) => normaliseSku(p.sku) === sku)
  for (const row of rows) {
    const landed = landedOn(costs.get(row.productId) ?? [], today)
    if (landed.costPerItem === 0) continue
    return {
      landed: crossConvert(landedCogsOf(landed), row.currency, displayCurrency, today, rates),
      missing: false,
      currency: row.currency,
    }
  }
  return { landed: null, missing: true, currency: rows[0]?.currency ?? null }
}

function sellingPriceOf(
  sku: string,
  catalog: SkuCatalogRow[],
  sold: { unitNet: number; units: number } | undefined,
  country: string | null,
  settings: UnitEconomicsSettings,
  displayCurrency: string,
  rates: RateTable,
  today: Date,
): { price: number | null; missing: boolean } {
  if (sold && sold.units > 0) {
    return { price: Math.round(sold.unitNet / sold.units), missing: false }
  }

  const row = catalog.find((p) => normaliseSku(p.sku) === sku)
  if (!row) return { price: null, missing: true }

  if (row.lastPrice > 0) {
    return {
      price: crossConvert(row.lastPrice, row.currency, displayCurrency, today, rates),
      missing: false,
    }
  }

  if (row.catalogPrice && row.catalogPrice > 0) {
    const vat = vatPercentFor(country, settings.vatRates) / 100
    const exVat = Math.round(row.catalogPrice / (1 + vat))
    return {
      price: crossConvert(exVat, row.currency, displayCurrency, today, rates),
      missing: false,
    }
  }

  return { price: null, missing: true }
}

/**
 * Unit economics for one period and one shop/country selection.
 *
 * Reuses the profit engine's live-order gate, cost timeline, shipping rates
 * and FX conversion so a figure here cannot disagree with Dashboard profit
 * about which orders counted. Landed extras (freight, duty) are added only
 * on this page: historical profit stays cost + handling.
 */
export function computeUnitEconomics(input: UnitEconomicsInput): UnitEconomicsResult {
  const tz = input.timezone ?? 'UTC'
  const tzFor = (shopId: string) => input.shopTimezones?.get(shopId) ?? tz
  const live = entriesIn(input.orders, input.from, input.to, tzFor)
  const shopById = new Map(input.shops.map((s) => [s.id, s]))

  const conv = (amount: number, order: EngineOrder) =>
    crossConvert(amount, order.currency, input.displayCurrency, order.placedAt, input.rates)
  const convCost = (amount: number, order: EngineOrder) =>
    crossConvert(amount, order.costCurrency, input.displayCurrency, order.placedAt, input.rates)

  const netSales = sum(live.map((e) => conv(e.order.netSales, e.order)))
  const shippingCharged = sum(live.map((e) => conv(e.order.shippingCharged, e.order)))
  const taxes = sum(live.map((e) => conv(e.order.taxTotal, e.order)))
  const netRevenue = netSales + shippingCharged
  const grossRevenue = netRevenue + taxes
  const orders = live.length

  const skuRatesIn = (currency: string) => {
    const out = new Map<string, ShippingPoint[]>()
    if (!input.shippingRates) return out
    for (const [sku, points] of input.shippingRates) {
      const same = points.filter((p) => p.currency === currency)
      if (same.length) out.set(sku, same)
    }
    return out
  }

  const fulfillment = sum(
    live.map((e) => {
      const perSku = (() => {
        const rates = skuRatesIn(e.order.costCurrency)
        let total = 0
        let any = false
        for (const item of e.order.items) {
          const point = shippingRateOn(rates.get(normaliseSku(item.sku)) ?? [], e.order.placedAt)
          if (!point) continue
          any = true
          total += point.perUnit * item.quantity
        }
        return any ? total : null
      })()
      const ratesForShop = input.fulfillmentRates?.get(e.order.shopId) ?? []
      return convCost(
        e.order.fulfillmentCost ?? perSku ?? fulfillmentOn(ratesForShop, e.order.placedAt),
        e.order,
      )
    }),
  )

  const fee = input.processingFee
  const transactionFees = !fee
    ? 0
    : sum(
        live
          .filter((e) => e.order.chargesGatewayFee !== false)
          .map((e) => {
            const pctPart = Math.round((e.order.total * fee.percent) / 100)
            const fixedPart = crossConvert(
              fee.fixedMinor,
              fee.currency,
              e.order.currency,
              e.order.placedAt,
              input.rates,
            )
            return conv(pctPart + fixedPart, e.order)
          }),
      )

  const landedCogsSold = sum(
    live.map((e) =>
      sum(
        e.order.items.map((item) => {
          const cost = landedOn(input.costs.get(item.productId) ?? [], e.order.placedAt)
          return convCost(item.quantity * landedCogsOf(cost), e.order)
        }),
      ),
    ),
  )

  const adSpend = sum(
    (input.adSpend ?? [])
      .filter((r) => spendInRange(r.date, input.from, input.to))
      .filter((r) => shopById.has(r.shopId))
      .map((r) => crossConvert(r.spend, r.currency, input.displayCurrency, r.date, input.rates)),
  )

  const refunded = input.orders.filter((o) => {
    if (o.status.toLowerCase() !== 'refunded') return false
    return entriesIn([{ ...o, status: 'completed' }], input.from, input.to, tzFor).length > 0
  })
  const paidOrRefunded = orders + refunded.length
  const refundRate = paidOrRefunded === 0 ? 0 : refunded.length / paidOrRefunded

  const contributionBeforeAds = netRevenue - landedCogsSold - fulfillment - transactionFees
  const assumedKeep = 1 - input.settings.refundRateAssumption
  const contributionAfterAds = Math.round(contributionBeforeAds * assumedKeep - adSpend)
  const maxCac = orders <= 0 ? null : Math.round((contributionBeforeAds * assumedKeep) / orders)

  const soldBySku = new Map<string, { name: string; units: number; unitNet: number }>()
  for (const e of live) {
    for (const item of e.order.items) {
      const sku = normaliseSku(item.sku)
      if (!sku) continue
      const cur = soldBySku.get(sku) ?? { name: item.sku, units: 0, unitNet: 0 }
      cur.units += item.quantity
      cur.unitNet += conv(item.lineNetTotal, e.order)
      soldBySku.set(sku, cur)
    }
  }

  const catalogBySku = new Map<string, SkuCatalogRow>()
  for (const row of input.catalog) {
    const sku = normaliseSku(row.sku)
    if (!sku || catalogBySku.has(sku)) continue
    catalogBySku.set(sku, row)
  }

  const skuKeys = new Set<string>([
    ...soldBySku.keys(),
    ...catalogBySku.keys(),
    ...input.inventory.map((r) => normaliseSku(r.sku)),
  ])

  const country = input.shops.length === 1 ? input.shops[0].country : input.shops[0]?.country ?? 'NO'

  const skus: SkuEconomics[] = [...skuKeys]
    .filter(Boolean)
    .map((sku) => {
      const sold = soldBySku.get(sku)
      const cat = catalogBySku.get(sku)
      const name = cat?.name ?? input.inventory.find((r) => normaliseSku(r.sku) === sku)?.name ?? sku
      const price = sellingPriceOf(
        sku,
        input.catalog,
        sold ? { unitNet: sold.unitNet, units: sold.units } : undefined,
        country,
        input.settings,
        input.displayCurrency,
        input.rates,
        input.today,
      )
      const cost = representativeCost(
        sku,
        input.catalog,
        input.costs,
        input.today,
        input.displayCurrency,
        input.rates,
      )

      const shipPoints = input.shippingRates?.get(sku) ?? []
      const ship = shipPoints.length
        ? shippingRateOn(
            shipPoints.filter((p) => p.currency === (cat?.currency ?? input.displayCurrency)),
            input.today,
          ) ?? shippingRateOn(shipPoints, input.today)
        : null
      const shopId = cat?.shopId ?? input.shops[0]?.id
      const perOrder = shopId
        ? fulfillmentOn(input.fulfillmentRates?.get(shopId) ?? [], input.today)
        : 0
      const fulfillmentMinor = ship
        ? crossConvert(ship.perUnit, ship.currency, input.displayCurrency, input.today, input.rates)
        : cat
          ? crossConvert(perOrder, cat.currency, input.displayCurrency, input.today, input.rates)
          : perOrder

      let feeMinor: number | null = 0
      if (price.price !== null && fee) {
        const vat = vatPercentFor(country, input.settings.vatRates) / 100
        const charged = Math.round(price.price * (1 + vat))
        const pctPart = Math.round((charged * fee.percent) / 100)
        const fixedPart = crossConvert(fee.fixedMinor, fee.currency, input.displayCurrency, input.today, input.rates)
        feeMinor = pctPart + fixedPart
      } else if (!fee) {
        feeMinor = 0
      }

      const fulfillmentAndFee =
        price.price === null ? null : fulfillmentMinor + (feeMinor ?? 0)

      const contribution =
        price.price === null || cost.landed === null || fulfillmentAndFee === null
          ? null
          : price.price - cost.landed - fulfillmentAndFee
      const contributionPct =
        contribution === null || !price.price ? null : contribution / price.price
      const breakEvenRoas =
        contributionPct === null || contributionPct <= 0 ? null : 1 / contributionPct

      return {
        sku,
        name,
        sellingPrice: price.price,
        sellingPriceMissing: price.missing,
        landedCogs: cost.landed,
        costMissing: cost.missing,
        fulfillmentAndFee,
        contribution,
        contributionPct,
        breakEvenRoas,
        maxCac: contribution,
        unitsSold: sold?.units ?? 0,
      }
    })
    .sort((a, b) => b.unitsSold - a.unitsSold || a.sku.localeCompare(b.sku))

  const inventory: InventoryCashRow[] = input.inventory
    .map((row) => {
      const sku = normaliseSku(row.sku)
      const cost = representativeCost(
        sku,
        input.catalog,
        input.costs,
        input.today,
        input.displayCurrency,
        input.rates,
      )
      const cash =
        row.onHand === null || cost.landed === null ? null : row.onHand * cost.landed
      return {
        sku,
        name: row.name,
        onHand: row.onHand,
        landedCogs: cost.landed,
        cashTiedUp: cash,
        daysOfCover: daysLeft(row.runsOutOn, input.today),
      }
    })
    .sort((a, b) => (b.cashTiedUp ?? -1) - (a.cashTiedUp ?? -1) || a.sku.localeCompare(b.sku))

  const alerts: UnitAlert[] = []
  for (const row of input.inventory) {
    if (row.overdueArrivals) {
      alerts.push({
        kind: 'overdue_po',
        sku: row.sku,
        name: row.name,
        message: `${row.overdueArrivals.quantity} units overdue since ${row.overdueArrivals.since.toISOString().slice(0, 10)}`,
      })
    }
    if (row.orderBy && row.quantity !== null && (row.daysLate !== null || daysLeft(row.orderBy, input.today) === 0 || (row.orderBy.getTime() - input.today.getTime()) / 86_400_000 <= 30)) {
      const late = row.daysLate !== null && row.daysLate > 0
      alerts.push({
        kind: 'reorder',
        sku: row.sku,
        name: row.name,
        message: late
          ? `Order ${row.quantity} units — ${row.daysLate} days late`
          : `Order ${row.quantity} units by ${row.orderBy.toISOString().slice(0, 10)}`,
      })
    }
  }
  alerts.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'overdue_po' ? -1 : 1
    return a.sku.localeCompare(b.sku)
  })

  const cashTiedUp = sum(inventory.map((r) => r.cashTiedUp ?? 0))

  return {
    displayCurrency: input.displayCurrency,
    kpis: {
      merInclVat: ratio(grossRevenue, adSpend),
      merExVat: ratio(netRevenue, adSpend),
      blendedCpo: orders <= 0 ? null : Math.round(adSpend / orders),
      maxCac,
      refundRate,
      contributionAfterAds,
      cashTiedUp,
      orders,
      adSpend,
      netRevenue,
      grossRevenue,
    },
    skus,
    inventory,
    alerts,
    missingCostSkus: skus.filter((s) => s.costMissing).length,
    days:
      input.includeDays === false
        ? []
        : eachDay(input.from, input.to).map((day) => {
            const { kpis: dayKpis } = computeUnitEconomics({
              ...input,
              from: day,
              to: day,
              includeDays: false,
            })
            return {
              date: day.toISOString().slice(0, 10),
              orders: dayKpis.orders,
              grossRevenue: dayKpis.grossRevenue,
              netRevenue: dayKpis.netRevenue,
              adSpend: dayKpis.adSpend,
              merInclVat: dayKpis.merInclVat,
              merExVat: dayKpis.merExVat,
              cpo: dayKpis.blendedCpo,
              refundRate: dayKpis.refundRate,
              contributionAfterAds: dayKpis.contributionAfterAds,
            }
          }),
  }
}
