import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth/current-user', () => ({ currentUser: vi.fn() }))

import { currentUser } from '@/lib/auth/current-user'
import { db } from '@/lib/db'
import { GET } from './route'

const TAG = `TEST-PACEAPI-${Date.now()}`
const NAME = `Panetti ${TAG} Oven`

const as = (role: string | null) =>
  vi.mocked(currentUser).mockResolvedValue(
    role ? ({ id: 'u1', email: 'a@b.c', role } as never) : null,
  )

beforeEach(() => as('OPERATIONS'))

afterEach(async () => {
  await db.salesPlanLine.deleteMany({ where: { name: { contains: TAG } } })
  await db.salesPlanName.deleteMany({ where: { name: { contains: TAG } } })
})

describe('GET /api/forecast/pace', () => {
  it('refuses anyone outside operations', async () => {
    as('MARKETING')
    expect((await GET(new Request('http://x/api/forecast/pace?year=2026&month=3'))).status).toBe(403)
    as(null)
    expect((await GET(new Request('http://x/api/forecast/pace?year=2026&month=3'))).status).toBe(403)
  })

  it('never lets a browser cache the pace figures', async () => {
    const res = await GET(new Request('http://x/api/forecast/pace?year=2026&month=3&brand=All&country=All'))
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
  })

  it('returns KPI cards, a day-by-day chart and SKU rows for the chosen month', async () => {
    await db.salesPlanLine.create({ data: { year: 2026, month: 3, name: NAME, units: 310 } })
    await db.salesPlanName.create({ data: { name: NAME, sku: null } })

    const body = await (await GET(new Request('http://x/api/forecast/pace?year=2026&month=3&brand=Panetti&country=All'))).json()
    expect(body.year).toBe(2026)
    expect(body.month).toBe(3)
    expect(body.kpis.monthForecast.units).toBeGreaterThanOrEqual(310)
    expect(body.chart).toHaveLength(31)
    expect(body.rows.some((r: { product: string }) => r.product === NAME)).toBe(true)
  })

  it('refuses a brand or country it does not know', async () => {
    expect((await GET(new Request('http://x/api/forecast/pace?year=2026&month=3&brand=Bellino'))).status).toBe(400)
    expect((await GET(new Request('http://x/api/forecast/pace?year=2026&month=3&country=US'))).status).toBe(400)
  })
})
