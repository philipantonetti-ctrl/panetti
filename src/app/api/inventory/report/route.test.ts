import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/inventory/load', () => ({ loadInventory: vi.fn() }))

import { loadInventory } from '@/lib/inventory/load'
import { GET } from './route'

const KEY = 'report-secret-key'

const TODAY = new Date('2026-08-13T12:00:00.000Z')
const inDays = (n: number) => new Date(TODAY.getTime() + n * 86_400_000)

function row(over: {
  sku: string
  quantity?: number | null
  orderBy?: Date | null
  productionDays?: number | null
  deliveryDays?: number | null
  runsOutOn?: Date | null
}) {
  const orderBy = over.orderBy === undefined ? inDays(10) : over.orderBy
  return {
    sku: over.sku,
    name: `Product ${over.sku}`,
    imageUrl: null,
    supplierName: 'Ningbo Foshan',
    stock: {
      quantity: over.quantity === undefined ? 40 : over.quantity,
      disagrees: false,
      byShop: [{ shopName: 'Panetti Norway', quantity: 40, updatedAt: TODAY }],
      source: 'visma' as const,
      visma: { quantity: 40, measuredAt: TODAY, onHand: 42, forShipping: true },
    },
    burn: 2,
    trend: 1.1,
    seasonal: true,
    thisMonth: { perDay: 2.2, source: 'last year' as const },
    forecast: {
      runsOutOn: over.runsOutOn === undefined ? inDays(40) : over.runsOutOn,
      gap: null,
      overdueArrivals: null,
      orderBy,
      daysLate: null,
      quantity: orderBy ? 200 : null,
      needed: orderBy ? 180 : null,
      raisedBy: orderBy ? ('minimum' as const) : null,
      onOrderWithoutEta: 0,
      note: over.productionDays === null || over.deliveryDays === null ? 'set lead times' : null,
    },
    byCountry: [{ country: 'NO', units: 12 }],
    supply: {
      productionDays: over.productionDays === undefined ? 30 : over.productionDays,
      deliveryDays: over.deliveryDays === undefined ? 20 : over.deliveryDays,
      moq: 100,
      unitsPerContainer: 50,
      coverDays: 90,
      arrivals: [{ quantity: 80, eta: inDays(15) }],
    },
  }
}

const call = (authorization?: string) =>
  GET(
    new Request('http://test/api/inventory/report', {
      headers: authorization ? { authorization } : undefined,
    }),
  )

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(TODAY)
  vi.stubEnv('SYNC_API_KEY', KEY)
  vi.mocked(loadInventory).mockResolvedValue({
    rows: [],
    unusable: [],
    stockFrom: [],
    shopCount: 0,
  } as never)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('GET /api/inventory/report', () => {
  it('refuses every caller when SYNC_API_KEY is unset', async () => {
    vi.stubEnv('SYNC_API_KEY', '')
    const res = await call(`Bearer ${KEY}`)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(loadInventory).not.toHaveBeenCalled()
  })

  it('refuses a missing, malformed, or wrong bearer token', async () => {
    expect((await call()).status).toBe(401)
    expect((await call('Bearer')).status).toBe(401)
    expect((await call(`Bearer wrong-secret`)).status).toBe(401)
    expect((await call(`Bearer ${KEY}-extra`)).status).toBe(401)
    expect(await (await call('Bearer wrong-secret')).json()).toEqual({ error: 'Unauthorized' })
    expect(loadInventory).not.toHaveBeenCalled()
  })

  it('never lets a cache keep live stock figures', async () => {
    const res = await call(`Bearer ${KEY}`)
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
  })

  it('returns summary counts, reorder tips, and the full SKU rows', async () => {
    vi.mocked(loadInventory).mockResolvedValue({
      rows: [
        row({ sku: 'SOON', orderBy: inDays(5), runsOutOn: inDays(20) }),
        row({ sku: 'EMPTY', quantity: 0, orderBy: inDays(2), runsOutOn: inDays(0) }),
        row({
          sku: 'NOLEAD',
          productionDays: null,
          deliveryDays: null,
          orderBy: null,
          runsOutOn: inDays(12),
        }),
        row({ sku: 'LATER', orderBy: inDays(80), runsOutOn: inDays(120) }),
      ],
      unusable: [{ shopName: 'Panetti Norway', name: 'Pizzetta Primo', sku: '0' }],
      stockFrom: ['Panetti Norway'],
      shopCount: 1,
    } as never)

    const res = await call(`Bearer ${KEY}`)
    expect(res.status).toBe(200)
    const body = await res.json()

    expect(body.generatedAt).toBe(TODAY.toISOString())
    expect(body.summary).toEqual({
      totalSkus: 4,
      needingReorderWithin30Days: 2,
      outOfStock: 1,
      missingLeadTimes: 1,
    })
    expect(body.reorderTips.map((t: { sku: string }) => t.sku)).toEqual(['EMPTY', 'SOON'])
    expect(body.reorderTips[0].orderBy).toBe(inDays(2).toISOString())
    expect(body.items).toHaveLength(4)
    expect(body.items[0].sku).toBe('SOON')
    expect(body.items[0].forecast.runsOutOn).toBe(inDays(20).toISOString())
    expect(body.items[0].forecast.orderBy).toBe(inDays(5).toISOString())
    expect(body.items[0].stock.byShop[0].updatedAt).toBe(TODAY.toISOString())
    expect(body.items[0].stock.visma.measuredAt).toBe(TODAY.toISOString())
    expect(body.items[0].supply.arrivals[0]).toEqual({
      quantity: 80,
      eta: inDays(15).toISOString(),
    })
    expect(body.items[0].supply.moq).toBe(100)
    expect(body.items[0].supply.unitsPerContainer).toBe(50)
    expect(body.excluded).toEqual([
      { shopName: 'Panetti Norway', name: 'Pizzetta Primo', sku: '0' },
    ])
    expect(body.missingLeadTimes).toEqual(['NOLEAD'])
    expect(JSON.stringify(body)).not.toContain(KEY)
  })
})
