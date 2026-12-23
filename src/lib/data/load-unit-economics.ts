import { db } from '../db'
import { resolvePreset, utcDay, type Preset } from '../dates'
import { rangeFromQuery } from '../api/range'
import { todayInZone } from '../tz'
import { getSetting } from '../settings'
import { loadMetricsInput } from './load'
import { loadInventory } from '../inventory/load'
import { normaliseSku } from '../inventory/sku'
import { shopCountry, isMarketCountry, isPanettiNorway, type MarketCountry } from '../unit-economics/country'
import { getUnitEconomicsSettings } from '../unit-economics/config'
import {
  computeUnitEconomics,
  type PeriodKey,
  type SkuCatalogRow,
  type UnitEconomicsResult,
} from '../metrics/unit-economics'
import type { CostBook } from '../metrics/types'

export type UnitEconomicsQuery = {
  period?: string | null
  preset?: string | null
  from?: string | null
  to?: string | null
  country?: string | null
  shop?: string | null
  shopId?: string | null
}

export type UnitEconomicsPayload = UnitEconomicsResult & {
  period: PeriodKey | 'custom' | Preset
  preset: Preset | 'custom'
  country: MarketCountry | 'all'
  shopId: string | null
  from: string
  to: string
  shops: { id: string; name: string; currency: string; country: string | null }[]
  settings: Awaited<ReturnType<typeof getUnitEconomicsSettings>>
}

function periodOf(raw: string | null | undefined): PeriodKey {
  return raw === '90d' ? '90d' : '30d'
}

const PRESETS: Preset[] = [
  'today', 'yesterday', 'this_week', 'this_month', 'this_year',
  'last_week', 'last_month', 'last_year',
  'last_7_days', 'last_30_days', 'last_90_days', 'last_12_months',
]

function rangeOf(
  query: UnitEconomicsQuery,
  today: Date,
  timezone: string,
): { from: Date; to: Date; preset: Preset | 'custom'; period: PeriodKey | 'custom' | Preset } {
  if (query.from && query.to) {
    const params = new URLSearchParams({ from: query.from, to: query.to })
    const range = rangeFromQuery(params, today, timezone)
    return { ...range, preset: 'custom', period: 'custom' }
  }
  if (query.preset && PRESETS.includes(query.preset as Preset)) {
    const preset = query.preset as Preset
    return { ...resolvePreset(preset, today), preset, period: preset }
  }
  const period = periodOf(query.period)
  const preset = period === '90d' ? 'last_90_days' : 'last_30_days'
  return { ...resolvePreset(preset, today), preset, period }
}

function countryOf(raw: string | null | undefined): MarketCountry | 'all' {
  if (!raw || raw.toLowerCase() === 'all') return raw?.toLowerCase() === 'all' ? 'all' : 'NO'
  const up = raw.toUpperCase()
  return isMarketCountry(up) ? up : 'NO'
}

/**
 * Gather live figures for the unit-economics page.
 *
 * Defaults to the last 30 days and Norway, which is the market the owner
 * opens on. Inventory cash is warehouse-wide: the shops mirror one shelf, so
 * filtering stock by country would invent nine warehouses.
 */
export async function loadUnitEconomics(query: UnitEconomicsQuery = {}): Promise<UnitEconomicsPayload> {
  const country = countryOf(query.country)
  const setting = await getSetting()
  const today = todayInZone(setting.timezone)
  const range = rangeOf(query, today, setting.timezone)
  const period = range.period

  const shopRows = await db.shop.findMany({
    where: { active: true },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, currency: true, wooUrl: true, timezone: true },
  })
  const shops = shopRows.map((s) => ({
    id: s.id,
    name: s.name,
    currency: s.currency,
    country: shopCountry(s),
  }))

  const requestedShop = query.shopId || query.shop
  let selected = shops
  let shopId: string | null = null
  let selectedCountry = country

  if (requestedShop) {
    selected = shops.filter((s) => s.id === requestedShop)
    shopId = selected[0]?.id ?? requestedShop
    selectedCountry = selected[0]?.country ?? country
  } else if (query.country) {
    selected = country === 'all' ? shops : shops.filter((s) => s.country === country)
    selectedCountry = country
  } else {
    // First open: Panetti Norway if that shop exists, otherwise the Norway rollup.
    const panetti = shops.find((s) => isPanettiNorway(s.name))
    if (panetti) {
      selected = [panetti]
      shopId = panetti.id
      selectedCountry = 'NO'
    } else {
      selected = shops.filter((s) => s.country === 'NO')
      selectedCountry = 'NO'
    }
  }

  const shopIds = selected.map((s) => s.id)
  const metrics = await loadMetricsInput({
    shopIds: shopIds.length ? shopIds : ['__none__'],
    from: range.from,
    to: range.to,
    timezone: setting.timezone,
  })

  // Several shops in one market still share a currency (every Norwegian store
  // is NOK). Showing those figures in USD would make a Norway filter look like
  // a consolidation of unlike things. Mixed-currency selections keep the
  // workspace display currency, same as the Dashboard.
  const selectedCurrencies = [...new Set(selected.map((s) => s.currency))]
  const displayCurrency =
    selectedCurrencies.length === 1 ? selectedCurrencies[0] : metrics.displayCurrency

  const productRows = shopIds.length
    ? await db.product.findMany({
        where: { shopId: { in: shopIds } },
        select: {
          id: true,
          shopId: true,
          sku: true,
          name: true,
          lastPrice: true,
          catalogPrice: true,
        },
      })
    : []

  const currencyByShop = new Map(shops.map((s) => [s.id, s.currency]))
  const catalog: SkuCatalogRow[] = productRows.map((p) => ({
    productId: p.id,
    shopId: p.shopId,
    sku: p.sku,
    name: p.name,
    lastPrice: p.lastPrice,
    catalogPrice: p.catalogPrice,
    currency: currencyByShop.get(p.shopId) ?? selected[0]?.currency ?? 'NOK',
  }))

  const costRows = productRows.length
    ? await db.productCost.findMany({
        where: { productId: { in: productRows.map((p) => p.id) } },
        orderBy: { effectiveFrom: 'asc' },
      })
    : []
  const costs: CostBook = new Map()
  for (const c of costRows) {
    const list = costs.get(c.productId) ?? []
    list.push({
      costPerItem: c.costPerItem,
      handlingCost: c.handlingCost,
      freightPerUnit: c.freightPerUnit,
      dutyPerUnit: c.dutyPerUnit,
      effectiveFrom: c.effectiveFrom,
    })
    costs.set(c.productId, list)
  }

  const inventoryView = await loadInventory(new Date())
  const settings = await getUnitEconomicsSettings()

  let inventory = inventoryView.rows.map((r) => ({
    sku: r.sku,
    name: r.name,
    onHand: r.stock.quantity,
    runsOutOn: r.forecast.runsOutOn,
    orderBy: r.forecast.orderBy,
    daysLate: r.forecast.daysLate,
    quantity: r.forecast.quantity,
    overdueArrivals: r.forecast.overdueArrivals,
  }))

  // Supply items are what the forecast lists. Until those exist, still show
  // cash tied up from the catalogue so the page is not blank on a fresh install.
  if (inventory.length === 0 && catalog.length) {
    const visma = await db.vismaStock.findMany({
      select: { sku: true, quantityOnHand: true, availableForShipment: true },
    })
    const vismaBySku = new Map(
      visma.map((v) => [normaliseSku(v.sku), v.availableForShipment ?? v.quantityOnHand]),
    )
    const stockRows = await db.product.findMany({
      where: { shopId: { in: shopIds }, stockQuantity: { not: null } },
      select: { sku: true, stockQuantity: true },
    })
    const shopStock = new Map<string, number>()
    for (const p of stockRows) {
      const sku = normaliseSku(p.sku)
      if (p.stockQuantity === null) continue
      // One warehouse, mirrored: keep the first reported figure rather than summing shops.
      if (!shopStock.has(sku)) shopStock.set(sku, p.stockQuantity)
    }
    const seen = new Set<string>()
    inventory = []
    for (const row of catalog) {
      const sku = normaliseSku(row.sku)
      if (!sku || seen.has(sku)) continue
      seen.add(sku)
      inventory.push({
        sku,
        name: row.name,
        onHand: vismaBySku.get(sku) ?? shopStock.get(sku) ?? null,
        runsOutOn: null,
        orderBy: null,
        daysLate: null,
        quantity: null,
        overdueArrivals: null,
      })
    }
  }

  // A shop or country filter lists that catalogue. On-hand stays the warehouse
  // figure: the shops mirror one shelf, they do not each hold their own stock.
  if (selected.length < shops.length) {
    const allowed = new Set(catalog.map((c) => normaliseSku(c.sku)).filter(Boolean))
    inventory = inventory.filter((r) => allowed.has(normaliseSku(r.sku)))
  }

  const result = computeUnitEconomics({
    shops: selected,
    orders: metrics.orders,
    costs,
    catalog,
    inventory,
    rates: metrics.rates,
    displayCurrency,
    from: range.from,
    to: range.to,
    today,
    settings,
    fulfillmentRates: metrics.fulfillmentRates,
    shippingRates: metrics.shippingRates,
    processingFee: metrics.processingFee,
    adSpend: metrics.adSpend,
    timezone: setting.timezone,
    shopTimezones: metrics.shopTimezones,
  })

  return {
    ...result,
    period,
    preset: range.preset,
    country: selectedCountry,
    shopId,
    from: utcDay(range.from).toISOString().slice(0, 10),
    to: utcDay(range.to).toISOString().slice(0, 10),
    shops,
    settings,
  }
}
