import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const cookieValue = { current: undefined as string | undefined }
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => (cookieValue.current ? { value: cookieValue.current } : undefined),
  }),
}))

const { GET, PUT } = await import('./route')
const { testSession } = await import('@/lib/auth/test-session')

const asRole = async (role: 'ADMIN' | 'OPERATIONS' | 'MARKETING' | 'AMBASSADOR') => {
  cookieValue.current = await testSession({
    userId: `ue-${role.toLowerCase()}`,
    email: `${role.toLowerCase()}@test.local`,
    role,
    ambassadorId: role === 'AMBASSADOR' ? 'amb-1' : null,
  })
}

beforeEach(() => {
  cookieValue.current = undefined
})

afterEach(() => {
  cookieValue.current = undefined
})

describe('GET /api/finance/unit-economics', () => {
  it('refuses anonymous callers, and the refusal is never cacheable', async () => {
    const res = await GET(new Request('http://localhost/api/finance/unit-economics'))
    expect(res.status).toBe(403)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
  })

  it('refuses marketing, who must never see profit or unit economics', async () => {
    await asRole('MARKETING')
    const res = await GET(new Request('http://localhost/api/finance/unit-economics?period=30d&country=NO'))
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.kpis).toBeUndefined()
    expect(body.skus).toBeUndefined()
  })

  it('refuses operations, who run the warehouse and never learn a margin', async () => {
    await asRole('OPERATIONS')
    const res = await GET(new Request('http://localhost/api/finance/unit-economics'))
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(JSON.stringify(body)).not.toMatch(/contribution|landedCogs|cashTiedUp|maxCac/i)
  })

  it('lets the owner load the payload', async () => {
    await asRole('ADMIN')
    const res = await GET(new Request('http://localhost/api/finance/unit-economics?period=30d&country=NO'))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    const body = await res.json()
    expect(body.period).toBe('30d')
    expect(body.country).toBe('NO')
    expect(body.kpis).toBeDefined()
    expect(Array.isArray(body.skus)).toBe(true)
    expect(Array.isArray(body.days)).toBe(true)
  })

  it('accepts an explicit from/to range and a named preset', async () => {
    await asRole('ADMIN')
    const custom = await GET(
      new Request('http://localhost/api/finance/unit-economics?from=2026-07-10&to=2026-07-10&country=NO'),
    )
    expect(custom.status).toBe(200)
    const customBody = await custom.json()
    expect(customBody.from).toBe('2026-07-10')
    expect(customBody.to).toBe('2026-07-10')
    expect(customBody.preset).toBe('custom')
    expect(customBody.days).toHaveLength(1)

    const today = await GET(
      new Request('http://localhost/api/finance/unit-economics?preset=today&country=NO'),
    )
    expect(today.status).toBe(200)
    const todayBody = await today.json()
    expect(todayBody.preset).toBe('today')
    expect(todayBody.from).toBe(todayBody.to)
    expect(todayBody.settings.vatRates.NO).toBe(25)
    expect(todayBody.settings.vatRates.FI).toBe(25.5)
    expect(todayBody.settings.vatRates.DE).toBe(19)
  })

  it('filters to one webshop when shopId is given', async () => {
    await asRole('ADMIN')
    const listed = await GET(new Request('http://localhost/api/finance/unit-economics?country=all'))
    const all = await listed.json()
    const shop = (all.shops as { id: string; name: string }[])[0]
    if (!shop) return
    const res = await GET(
      new Request(`http://localhost/api/finance/unit-economics?shopId=${shop.id}&preset=last_30_days`),
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.shopId).toBe(shop.id)
    expect(Array.isArray(body.days)).toBe(true)
  })
})

describe('PUT /api/finance/unit-economics', () => {
  it('refuses marketing and operations', async () => {
    await asRole('MARKETING')
    expect(
      (
        await PUT(
          new Request('http://localhost/api/finance/unit-economics', {
            method: 'PUT',
            body: JSON.stringify({ targetContributionMargin: 0.4 }),
          }),
        )
      ).status,
    ).toBe(403)

    await asRole('OPERATIONS')
    expect(
      (
        await PUT(
          new Request('http://localhost/api/finance/unit-economics', {
            method: 'PUT',
            body: JSON.stringify({ refundRateAssumption: 0.1 }),
          }),
        )
      ).status,
    ).toBe(403)
  })
})
