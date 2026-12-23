import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth/current-user', () => ({ currentUser: vi.fn() }))

import { currentUser } from '@/lib/auth/current-user'
import { db } from '@/lib/db'
import { GET } from './route'

const TAG = `TEST-BUDGAPI-${Date.now()}`
const NAME = `Panetti ${TAG} Oven`

beforeEach(() => {
  vi.mocked(currentUser).mockResolvedValue({ id: 'u1', email: 'a@b.c', role: 'ADMIN' } as never)
})

afterEach(async () => {
  await db.salesPlanLine.deleteMany({ where: { name: { contains: TAG } } })
})

describe('GET /api/forecast/budget', () => {
  it('refuses anyone outside operations', async () => {
    vi.mocked(currentUser).mockResolvedValue({ id: 'u1', email: 'a@b.c', role: 'MARKETING' } as never)
    expect((await GET(new Request('http://x/api/forecast/budget?year=2027'))).status).toBe(403)
  })

  it('defaults to 2027 and lists twelve months', async () => {
    await db.salesPlanLine.create({ data: { year: 2027, month: 1, name: NAME, units: 120 } })
    const body = await (await GET(new Request('http://x/api/forecast/budget'))).json()
    expect(body.year).toBe(2027)
    expect(body.months).toHaveLength(12)
    expect(body.months[0].units).toBeGreaterThanOrEqual(120)
    expect(body.months[0].skuCount).toBeGreaterThanOrEqual(1)
  })
})
