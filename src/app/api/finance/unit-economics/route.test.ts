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
    expect(body.settings.vatRates.NO).toBe(25)
    expect(body.settings.vatRates.FI).toBe(25.5)
    expect(body.settings.vatRates.DE).toBe(19)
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
