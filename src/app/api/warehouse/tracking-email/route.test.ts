import { expect, it, vi } from 'vitest'
import { POST } from './route'
import { sendTracking } from '@/lib/warehouse/send-tracking'

vi.mock('@/lib/auth/current-user', () => ({ currentUser: async () => ({ role: 'OPERATIONS' }) }))
vi.mock('@/lib/warehouse/send-tracking', async original => ({
  ...await original<typeof import('@/lib/warehouse/send-tracking')>(), sendTracking: vi.fn().mockResolvedValue({ status: 'preview' }),
}))

it.each([
  ['Panetti.no', undefined, 'BRING'],
  ['www.Mazzetti.se', 'BRING', 'DHL'],
  ['other.example', 'DHL', 'DHL'],
] as const)('resolves %s on the server before previewing', async (shop, supplied, expected) => {
  const res = await POST(new Request('http://localhost', { method: 'POST',
    body: JSON.stringify({ action: 'preview', shop, carrier: supplied, reference: 'LEDTEK-001', orderNumber: '123' }) }))
  expect(res.status).toBe(200)
  expect(sendTracking).toHaveBeenLastCalledWith(expect.objectContaining({ carrier: expected }), true, undefined)
})
