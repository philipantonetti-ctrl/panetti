import { randomUUID } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import { db } from '../db'
import { sendEmail } from '../email/send'
import { sendTracking } from './send-tracking'

vi.mock('../email/send', async original => ({ ...await original<typeof import('../email/send')>(), sendEmail: vi.fn() }))

it('previews without a reservation and accepts only one send for concurrent delivery imports', async () => {
  const id = randomUUID()
  const host = id + '.example.no'
  const shop = await db.shop.create({ data: { name: 'Panetti tracking test ' + id, currency: 'NOK', wooUrl: 'https://' + host } })
  try {
    const order = await db.order.create({ data: {
      shopId: shop.id, externalId: '123', number: '00123', placedAt: new Date(), status: 'processing', currency: 'NOK',
      grossSales: 100, discountTotal: 0, netSales: 100, shippingCharged: 0, taxTotal: 0, total: 100, customerEmail: 'customer@example.test',
    } })
    const delivery = { shop: host, orderNumber: order.number, reference: 'LEDTEK-' + id, carrier: 'DHL' } as const
    vi.stubEnv('POSTMARK_SERVER_TOKEN', 'test')
    vi.stubEnv('EMAIL_FROM', 'shop@example.test')
    vi.stubEnv('TRACKING_EMAIL_SHOPS', host)
    vi.stubEnv('TRACKING_EMAIL_GOLIVE_AT', '2020-01-01T00:00:00Z')
    vi.stubEnv('TRACKING_EMAIL_KILL_SWITCH', 'off')
    vi.stubEnv('TRACKING_EMAIL_DRY_RUN', 'off')
    vi.mocked(sendEmail).mockResolvedValue({ postmarkId: 'mock' })
    expect(await sendTracking(delivery, true)).toMatchObject({ to: 'customer@example.test', status: 'preview' })
    expect(sendEmail).not.toHaveBeenCalled()
    await expect(sendTracking(delivery, false, 'old@example.test')).rejects.toThrow(/changed/)
    const deliveries = await Promise.allSettled([sendTracking(delivery), sendTracking(delivery)])
    expect(deliveries.some(r => r.status === 'fulfilled' && r.value.status === 'sent')).toBe(true)
    expect(await sendTracking(delivery)).toEqual({ status: 'already-sent' })
    expect(sendEmail).toHaveBeenCalledTimes(1)
    await expect(sendTracking({ ...delivery, reference: 'OTHER' })).rejects.toThrow(/reserved/)
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).trackingMailSentAt).toBeInstanceOf(Date)
  } finally {
    vi.unstubAllEnvs()
    await db.shop.delete({ where: { id: shop.id } })
  }
})
