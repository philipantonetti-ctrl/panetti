import { beforeEach, expect, it, vi } from 'vitest'
import { POST } from './route'
import { db } from '@/lib/db'
import { PostmarkError, sendEmail } from '@/lib/email/send'

vi.mock('@/lib/db', () => ({ db: {
  order: { findMany: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  shop: { findMany: vi.fn() },
} }))
vi.mock('@/lib/email/send', async original => ({ ...await original<typeof import('@/lib/email/send')>(), sendEmail: vi.fn() }))

const properties = { Webshop: 'panetti.no', 'Webshop order number': '123', Carrier: 'DHL', 'Tracking reference': 'LEDTEK-030019' }
const xml = '<NYCE.LOGIC><Data><CustomerOrderDelivery><CustomerOrders><CustomerOrder/></CustomerOrders><CustomProperties>'
  + Object.entries(properties).map(([name, value]) => `<CustomerOrderDeliveryCustomProperty><Name>${name}</Name><Value>${value}</Value></CustomerOrderDeliveryCustomProperty>`).join('')
  + '</CustomProperties></CustomerOrderDelivery></Data></NYCE.LOGIC>'
const request = (token = 'secret') => POST(new Request('https://example.test/api/webhooks/s3pl/tracking', {
  method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: xml,
}))
const order = { id: 'o1', customerName: 'Anna', customerEmail: 'anna@example.test', placedAt: new Date(), total: 499000, currency: 'NOK', items: [], shipments: [] }
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('S3PL_TRACKING_SECRET', 'secret')
  vi.stubEnv('POSTMARK_SERVER_TOKEN', 'test')
  vi.stubEnv('EMAIL_FROM', 'shop@example.test')
  vi.stubEnv('TRACKING_EMAIL_SHOPS', 'panetti.no')
  vi.stubEnv('TRACKING_EMAIL_GOLIVE_AT', '2020-01-01T00:00:00Z')
  vi.stubEnv('TRACKING_EMAIL_DRY_RUN', 'off')
  vi.stubEnv('TRACKING_EMAIL_KILL_SWITCH', 'off')
  vi.mocked(db.shop.findMany).mockResolvedValue([{ id: 'shop', wooUrl: 'https://www.panetti.no/', name: 'Panetti Norway', mailboxes: [] }] as never)
  vi.mocked(db.order.findMany).mockResolvedValue([order] as never)
  vi.mocked(db.order.updateMany).mockResolvedValue({ count: 1 })
  vi.mocked(sendEmail).mockResolvedValue({ postmarkId: 'sent' })
})
it('requires the warehouse credential before reading customer records', async () => {
  expect((await request('wrong')).status).toBe(401)
  expect(db.shop.findMany).not.toHaveBeenCalled()
})
it('sends the separate tracking email to the matched webshop customer', async () => {
  expect((await request()).status).toBe(200)
  expect(sendEmail).toHaveBeenCalledWith(order.customerEmail, 'Pakken din er på vei! (ordre #123)', expect.stringContaining('https://tracking.bring.com/tracking/LEDTEK-030019'), expect.objectContaining({
    from: 'Panetti <post@panetti.no>', replyTo: 'post@panetti.no', html: expect.stringContaining('nærmeste hentested'),
  }))
})
it('acknowledges a replay of an accepted send without another email', async () => {
  vi.mocked(db.order.updateMany).mockResolvedValue({ count: 0 })
  vi.mocked(db.order.findUnique).mockResolvedValue({ trackingMailSentAt: new Date(), trackingMailReference: 'LEDTEK-030019', trackingMailCarrier: 'BRING' } as never)
  expect((await request()).status).toBe(200)
  expect(sendEmail).not.toHaveBeenCalled()
})
it('refuses an ambiguous order match', async () => {
  vi.mocked(db.order.findMany).mockResolvedValue([order, order] as never)
  expect((await request()).status).toBe(409)
  expect(sendEmail).not.toHaveBeenCalled()
})
it('releases the claim for a confirmed refusal but retains it after a network timeout', async () => {
  vi.mocked(sendEmail).mockRejectedValueOnce(new PostmarkError('Inactive', 422, 406))
  expect((await request()).status).toBe(502)
  expect(db.order.update).toHaveBeenCalledWith(expect.objectContaining({ data: { trackingMailClaimedAt: null } }))
  vi.mocked(db.order.update).mockClear()
  vi.mocked(sendEmail).mockRejectedValueOnce(new Error('timeout'))
  expect((await request()).status).toBe(502)
  expect(db.order.update).not.toHaveBeenCalled()
})
