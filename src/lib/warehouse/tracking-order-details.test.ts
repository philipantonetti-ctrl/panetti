import { beforeEach, expect, it, vi } from 'vitest'
import { trackingOrderDetails } from './tracking-order-details'
import { fetchOrderRaw } from '../woo/client'

vi.mock('../secrets', () => ({ decryptSecret: () => 'test' }))
vi.mock('../woo/client', () => ({ fetchOrderRaw: vi.fn() }))

const order = { externalId: '123', number: 'N-0123', customerEmail: 'ola@example.test', placedAt: new Date(),
  total: 99900, currency: 'NOK', items: [{ name: 'Local product', quantity: 1, product: { imageUrl: null } }],
  shipments: [{ collectedAt: null, handedInAt: null }] }
const shop = { wooUrl: 'https://panetti.no', wooKey: 'key', wooSecret: 'secret' }
const live = { id: 123, number: order.number, billing: { email: 'Ola@example.test' }, currency: 'NOK', total: '999.00',
  shipping: { address_1: 'Testgata 1', city: 'Oslo', postcode: '0001' },
  line_items: [{ name: 'Pizza oven', quantity: 1, total: '799.20', total_tax: '199.80' }] }

beforeEach(() => vi.resetAllMocks())
it('shows the shipping address and tax-inclusive line total from the matching Woo order', async () => {
  vi.mocked(fetchOrderRaw).mockResolvedValue(live)
  const result = await trackingOrderDetails(order, shop)
  expect(result.items[0].amount).toBe(99900)
  expect(result.address).toEqual(['Testgata 1', '0001 Oslo'])
  expect(result.stage).toBe('ready')
})
it('keeps synced order details when Woo is unavailable or belongs to a different recipient', async () => {
  vi.mocked(fetchOrderRaw).mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ ...live, billing: { email: 'other@example.test' } })
  for (let i = 0; i < 2; i++) {
    const result = await trackingOrderDetails(order, shop)
    expect(result.items[0].name).toBe('Local product')
    expect(result.address).toBeUndefined()
  }
})
