import { describe, expect, it } from 'vitest'
import { computeUnitEconomics, type UnitEconomicsInput } from './unit-economics'
import { UNIT_ECONOMICS_DEFAULTS } from '../unit-economics/config'
import type { EngineOrder } from './types'

const TODAY = new Date('2026-07-15T12:00:00Z')

const order = (over: Partial<EngineOrder> = {}): EngineOrder => ({
  id: 'o1',
  shopId: 'no',
  placedAt: new Date('2026-07-10T10:00:00Z'),
  status: 'completed',
  currency: 'NOK',
  costCurrency: 'NOK',
  grossSales: 100_000,
  discountTotal: 0,
  netSales: 100_000,
  shippingCharged: 0,
  taxTotal: 25_000,
  total: 125_000,
  ambassadorId: null,
  commissionRate: 0,
  items: [{ productId: 'p1', sku: 'OVEN', quantity: 1, lineNetTotal: 100_000 }],
  ...over,
})

const base = (over: Partial<UnitEconomicsInput> = {}): UnitEconomicsInput => ({
  shops: [{ id: 'no', name: 'Panetti Norway', currency: 'NOK', country: 'NO' }],
  orders: [order()],
  costs: new Map([
    [
      'p1',
      [
        {
          costPerItem: 40_000,
          handlingCost: 1_000,
          freightPerUnit: 2_000,
          dutyPerUnit: 1_000,
          effectiveFrom: new Date('2026-01-01'),
        },
      ],
    ],
  ]),
  catalog: [
    {
      productId: 'p1',
      shopId: 'no',
      sku: 'OVEN',
      name: 'Pizza oven',
      lastPrice: 100_000,
      catalogPrice: 125_000,
      currency: 'NOK',
    },
  ],
  inventory: [
    {
      sku: 'OVEN',
      name: 'Pizza oven',
      onHand: 10,
      runsOutOn: new Date('2026-08-14T00:00:00Z'),
      orderBy: new Date('2026-07-20T00:00:00Z'),
      daysLate: null,
      quantity: 20,
      overdueArrivals: null,
    },
  ],
  rates: new Map(),
  displayCurrency: 'NOK',
  from: new Date('2026-06-16'),
  to: new Date('2026-07-15'),
  today: TODAY,
  settings: { ...UNIT_ECONOMICS_DEFAULTS, vatRates: { ...UNIT_ECONOMICS_DEFAULTS.vatRates } },
  fulfillmentRates: new Map([['no', [{ perOrder: 5_000, effectiveFrom: new Date('2026-01-01') }]]]),
  processingFee: { percent: 2, fixedMinor: 0, currency: 'NOK' },
  adSpend: [{ shopId: 'no', date: new Date('2026-07-10'), spend: 25_000, currency: 'NOK' }],
  timezone: 'UTC',
  ...over,
})

describe('computeUnitEconomics', () => {
  it('computes blended MER including and excluding VAT', () => {
    const { kpis } = computeUnitEconomics(base())
    // Gross 1250.00 / ads 250.00 = 5; net 1000.00 / 250.00 = 4
    expect(kpis.merInclVat).toBeCloseTo(5)
    expect(kpis.merExVat).toBeCloseTo(4)
  })

  it('computes blended CPO against max CAC', () => {
    const { kpis } = computeUnitEconomics(base())
    expect(kpis.blendedCpo).toBe(25_000)
    expect(kpis.maxCac).not.toBeNull()
    expect(kpis.maxCac!).toBeGreaterThan(0)
  })

  it('reports the actual refund rate from voided orders in the period', () => {
    const { kpis } = computeUnitEconomics(
      base({
        orders: [
          order(),
          order({ id: 'o2', status: 'refunded', items: [{ productId: 'p1', sku: 'OVEN', quantity: 1, lineNetTotal: 100_000 }] }),
        ],
      }),
    )
    expect(kpis.refundRate).toBeCloseTo(0.5)
    expect(kpis.orders).toBe(1)
  })

  it('uses landed COGS, not factory cost alone, in contribution after ads', () => {
    const withLanded = computeUnitEconomics(base())
    const factoryOnly = computeUnitEconomics(
      base({
        costs: new Map([
          ['p1', [{ costPerItem: 40_000, handlingCost: 1_000, effectiveFrom: new Date('2026-01-01') }]],
        ]),
      }),
    )
    expect(withLanded.kpis.contributionAfterAds).toBeLessThan(factoryOnly.kpis.contributionAfterAds)
  })

  it('ties cash up as on-hand units times landed COGS', () => {
    const { kpis, inventory } = computeUnitEconomics(base())
    // 10 * (40000+1000+2000+1000) = 440_000
    expect(inventory[0].cashTiedUp).toBe(440_000)
    expect(kpis.cashTiedUp).toBe(440_000)
  })

  it('builds per-SKU contribution, break-even ROAS and max CAC', () => {
    const sku = computeUnitEconomics(base()).skus.find((s) => s.sku === 'OVEN')
    expect(sku).toBeDefined()
    expect(sku!.sellingPrice).toBe(100_000)
    expect(sku!.landedCogs).toBe(44_000)
    expect(sku!.costMissing).toBe(false)
    expect(sku!.contribution).not.toBeNull()
    expect(sku!.breakEvenRoas).toBeCloseTo(1 / sku!.contributionPct!)
    expect(sku!.maxCac).toBe(sku!.contribution)
  })

  it('says when a selling price is missing rather than inventing one', () => {
    const sku = computeUnitEconomics(
      base({
        orders: [],
        catalog: [
          {
            productId: 'p1',
            shopId: 'no',
            sku: 'OVEN',
            name: 'Pizza oven',
            lastPrice: 0,
            catalogPrice: null,
            currency: 'NOK',
          },
        ],
      }),
    ).skus.find((s) => s.sku === 'OVEN')
    expect(sku!.sellingPriceMissing).toBe(true)
    expect(sku!.sellingPrice).toBeNull()
    expect(sku!.contribution).toBeNull()
  })

  it('flags a missing product cost instead of treating it as free', () => {
    const sku = computeUnitEconomics(base({ costs: new Map() })).skus.find((s) => s.sku === 'OVEN')
    expect(sku!.costMissing).toBe(true)
    expect(sku!.landedCogs).toBeNull()
    expect(sku!.contribution).toBeNull()
  })

  it('raises overdue PO and reorder alerts', () => {
    const { alerts } = computeUnitEconomics(
      base({
        inventory: [
          {
            sku: 'OVEN',
            name: 'Pizza oven',
            onHand: 2,
            runsOutOn: new Date('2026-07-16T00:00:00Z'),
            orderBy: new Date('2026-07-01T00:00:00Z'),
            daysLate: 14,
            quantity: 30,
            overdueArrivals: { quantity: 12, since: new Date('2026-07-01T00:00:00Z') },
          },
        ],
      }),
    )
    expect(alerts.some((a) => a.kind === 'overdue_po')).toBe(true)
    expect(alerts.some((a) => a.kind === 'reorder')).toBe(true)
  })

  it('returns null MER when no ads ran, rather than dividing by zero', () => {
    const { kpis } = computeUnitEconomics(base({ adSpend: [] }))
    expect(kpis.merInclVat).toBeNull()
    expect(kpis.merExVat).toBeNull()
    expect(kpis.blendedCpo).toBe(0)
  })

  it('breaks the selected range into one row per day, using the same KPI rules', () => {
    const { days, kpis } = computeUnitEconomics(
      base({
        from: new Date('2026-07-10'),
        to: new Date('2026-07-11'),
        orders: [
          order({ id: 'd1', placedAt: new Date('2026-07-10T10:00:00Z') }),
          order({ id: 'd2', placedAt: new Date('2026-07-11T10:00:00Z') }),
        ],
        adSpend: [
          { shopId: 'no', date: new Date('2026-07-10'), spend: 25_000, currency: 'NOK' },
          { shopId: 'no', date: new Date('2026-07-11'), spend: 10_000, currency: 'NOK' },
        ],
      }),
    )
    expect(days.map((d) => d.date)).toEqual(['2026-07-10', '2026-07-11'])
    expect(days[0].orders).toBe(1)
    expect(days[1].orders).toBe(1)
    expect(days[0].adSpend).toBe(25_000)
    expect(days[1].merExVat).toBeCloseTo(10)
    expect(kpis.orders).toBe(2)
  })
})
