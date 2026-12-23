import { afterEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { loadBudget, loadPace } from './load'

const TAG = `TEST-PACE-${Date.now()}`
const SKU = `${TAG}-OVEN`
const NAME = `Panetti ${TAG} Oven`
const YEAR = 2026
const MONTH = 3
const NOW = new Date('2026-03-10T12:00:00Z')

afterEach(async () => {
  await db.orderItem.deleteMany({ where: { sku: { startsWith: TAG } } })
  await db.order.deleteMany({ where: { shop: { name: { startsWith: TAG } } } })
  await db.product.deleteMany({ where: { sku: { startsWith: TAG } } })
  await db.shop.deleteMany({ where: { name: { startsWith: TAG } } })
  await db.salesPlanLine.deleteMany({ where: { name: { contains: TAG } } })
  await db.salesPlanName.deleteMany({ where: { name: { contains: TAG } } })
})

async function fixture() {
  const shop = await db.shop.create({
    data: { name: `${TAG} Panetti Norway`, currency: 'NOK', wooUrl: 'https://panetti.no' },
  })
  const product = await db.product.create({
    data: {
      shopId: shop.id,
      externalId: SKU,
      sku: SKU,
      name: NAME,
      lastPrice: 10000,
    },
  })
  await db.salesPlanLine.create({ data: { year: YEAR, month: MONTH, name: NAME, units: 310 } })
  await db.salesPlanName.create({ data: { name: NAME, sku: SKU } })

  // Mix history: 2 NO for every 1 SE, so a 310 plan splits 207 / 103.
  for (const [country, units, n] of [['NO', 2, 1], ['SE', 1, 2]] as const) {
    const order = await db.order.create({
      data: {
        shopId: shop.id,
        externalId: `${SKU}-mix-${n}`,
        number: `mix-${n}`,
        placedAt: new Date('2026-01-15T10:00:00Z'),
        status: 'completed',
        currency: 'NOK',
        grossSales: 0, discountTotal: 0, netSales: 0,
        shippingCharged: 0, taxTotal: 0, total: 0,
        shippingCountry: country,
      },
    })
    await db.orderItem.create({
      data: {
        orderId: order.id, productId: product.id, sku: SKU, name: NAME,
        quantity: units, unitPrice: 10000, lineNetTotal: units * 10000,
      },
    })
  }

  const live = await db.order.create({
    data: {
      shopId: shop.id,
      externalId: `${SKU}-live`,
      number: 'live',
      placedAt: new Date('2026-03-05T10:00:00Z'),
      status: 'completed',
      currency: 'NOK',
      grossSales: 40000, discountTotal: 0, netSales: 40000,
      shippingCharged: 0, taxTotal: 0, total: 40000,
      shippingCountry: 'NO',
    },
  })
  await db.orderItem.create({
    data: {
      orderId: live.id, productId: product.id, sku: SKU, name: NAME,
      quantity: 4, unitPrice: 10000, lineNetTotal: 40000,
    },
  })
}

describe('loadPace', () => {
  it('reads the month plan, live orders, and a linear expected MTD', async () => {
    await fixture()
    const view = await loadPace({ year: YEAR, month: MONTH, brand: 'Panetti', country: 'All', now: NOW })
    const row = view.rows.find((r) => r.sku === SKU && r.country === 'NO')
    expect(row).toBeDefined()
    expect(row!.actualMtd).toBe(4)
    expect(row!.monthForecast).toBeGreaterThan(0)
    expect(view.daysElapsed).toBe(10)
    expect(view.daysInMonth).toBe(31)
    expect(view.kpis.actualMtd.units).toBeGreaterThanOrEqual(4)
    expect(view.chart).toHaveLength(31)
    expect(view.chart[4].actualCumulative).toBeGreaterThanOrEqual(4)
  })

  it('filters actuals to the chosen country', async () => {
    await fixture()
    const view = await loadPace({ year: YEAR, month: MONTH, brand: 'All', country: 'SE', now: NOW })
    expect(view.rows.filter((r) => r.sku === SKU).every((r) => r.country === 'SE')).toBe(true)
    expect(view.rows.find((r) => r.sku === SKU)?.actualMtd ?? 0).toBe(0)
  })

  it('zeros expected MTD for a month that has not started', async () => {
    await fixture()
    const view = await loadPace({
      year: YEAR, month: MONTH, brand: 'Panetti', country: 'All',
      now: new Date('2026-02-10T12:00:00Z'),
    })
    expect(view.monthKind).toBe('future')
    expect(view.kpis.expectedMtd.units).toBe(0)
    expect(view.expectedLabel).toMatch(/not started/i)
  })
})

describe('loadBudget', () => {
  it('sums units and SKU count per month', async () => {
    await db.salesPlanLine.create({ data: { year: YEAR, month: MONTH, name: NAME, units: 310 } })
    await db.salesPlanName.create({ data: { name: NAME, sku: SKU } })
    const view = await loadBudget(YEAR)
    const march = view.months.find((m) => m.month === MONTH)!
    expect(march.units).toBeGreaterThanOrEqual(310)
    expect(march.skuCount).toBeGreaterThanOrEqual(1)
    expect(view.months).toHaveLength(12)
  })
})
