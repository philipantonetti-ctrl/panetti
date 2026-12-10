import { randomUUID } from 'node:crypto'
import { afterAll, expect, it, vi } from 'vitest'
import { db } from '../db'
import { sendEmail } from '../email/send'
import { processReportMail } from './process-report-mail'
import { sendTracking } from './send-tracking'
import { anchorsWrappingBlocks } from './tracking-mail-premium'

vi.mock('../email/send', async original => ({ ...await original<typeof import('../email/send')>(), sendEmail: vi.fn() }))

const id = randomUUID()
const parcel = '473325380044440001'
const noon = new Date('2026-06-15T10:00:00Z')
const linkedAt = new Date('2026-06-15T08:00:00Z')
let shopId = ''
let orderId = ''
let importId = ''

async function resetOrder() {
  await db.order.update({ where: { id: orderId }, data: { trackingMailReference: null, trackingMailCarrier: null, trackingMailClaimedAt: null, trackingMailSentAt: null } })
  await db.shipment.updateMany({ where: { trackingNumber: parcel }, data: { createdAt: linkedAt, collectedAt: null, availableAt: null } })
}

function allow() {
  vi.stubEnv('TRACKING_EMAIL_SHOPS', 'panetti.no')
  vi.stubEnv('TRACKING_EMAIL_GOLIVE_AT', '2026-06-01T00:00:00Z')
  vi.stubEnv('TRACKING_EMAIL_KILL_SWITCH', 'off')
  vi.stubEnv('TRACKING_EMAIL_DRY_RUN', 'off')
  vi.stubEnv('TRACKING_EMAIL_GROUP_MINUTES', '20')
  vi.stubEnv('POSTMARK_SERVER_TOKEN', 'test')
  vi.stubEnv('EMAIL_FROM', 'other@example.test')
  vi.stubEnv('TRACKING_EMAIL_ASSET_BASE', 'https://panetti.no/wp-content/uploads/2026/12/trk-')
}

const delivery = { shop: 'panetti.no', orderNumber: '10842', reference: 'LEDTEK-' + id.slice(0, 8), carrier: 'BRING' as const, parcels: [parcel] }

afterAll(async () => {
  vi.unstubAllEnvs()
  await db.shipment.deleteMany({ where: { trackingNumber: parcel } })
  if (importId) await db.trackingImport.delete({ where: { id: importId } }).catch(() => {})
  if (shopId) await db.shop.delete({ where: { id: shopId } }).catch(() => {})
})

it('gates the customer email: allow-list, go-live, kill switch, dry run, grouping, dedupe and Reply-To', async () => {
  const shop = await db.shop.create({ data: {
    name: 'Panetti Norway ' + id, currency: 'NOK', wooUrl: 'https://panetti.no', timezone: 'Europe/Oslo',
    reminderSenderEmail: 'support@panetti.example',
  } })
  shopId = shop.id
  const product = await db.product.create({ data: { shopId, externalId: '20532', sku: 'PANPIZPRO', name: 'Panetti Pizzetta Pro – Elektrisk pizzaovn' } })
  const order = await db.order.create({ data: {
    shopId, externalId: 'trk-' + id, number: '10842', placedAt: new Date('2026-06-10T12:00:00Z'), status: 'processing',
    currency: 'NOK', grossSales: 319920, discountTotal: 0, netSales: 319920, shippingCharged: 0, taxTotal: 79980, total: 399900,
    customerEmail: 'customer@example.test', customerName: 'Ola Nordmann',
    items: { create: { productId: product.id, sku: 'PANPIZPRO', name: product.name, quantity: 1, unitPrice: 319920, lineNetTotal: 319920 } },
  } })
  orderId = order.id
  await db.shipment.create({ data: { trackingNumber: parcel, carrier: 'BRING', orderId, createdAt: linkedAt, linkSource: 'BRING_EMAIL' } })
  vi.mocked(sendEmail).mockResolvedValue({ postmarkId: 'mock' })

  allow()
  vi.stubEnv('TRACKING_EMAIL_SHOPS', '')
  expect(await sendTracking(delivery, false, undefined, orderId, noon)).toMatchObject({ status: 'skipped' })
  expect(await db.order.findUniqueOrThrow({ where: { id: orderId } })).toMatchObject({ trackingMailClaimedAt: null })
  expect(sendEmail).not.toHaveBeenCalled()

  allow()
  vi.stubEnv('TRACKING_EMAIL_GOLIVE_AT', '2026-06-15T12:00:00Z')
  expect(await sendTracking(delivery, false, undefined, orderId, noon)).toMatchObject({ status: 'skipped', reason: 'Parcel was linked before go-live' })
  expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).trackingMailClaimedAt).toBeNull()

  allow()
  vi.stubEnv('TRACKING_EMAIL_KILL_SWITCH', 'on')
  expect(await sendTracking(delivery, false, undefined, orderId, noon)).toMatchObject({ status: 'waiting' })
  expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).trackingMailClaimedAt).toBeNull()

  allow()
  await db.shipment.update({ where: { trackingNumber: parcel }, data: { createdAt: new Date('2026-06-15T09:50:00Z') } })
  expect(await sendTracking(delivery, false, undefined, orderId, noon)).toMatchObject({ status: 'waiting', reason: 'Waiting for sibling parcels' })
  expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).trackingMailClaimedAt).toBeNull()
  await resetOrder()

  allow()
  vi.stubEnv('TRACKING_EMAIL_DRY_RUN', 'on')
  const dry = await sendTracking(delivery, false, undefined, orderId, noon)
  expect(dry).toMatchObject({ status: 'dry-run' })
  expect(dry.status === 'dry-run' && dry.reason).toContain(`would send to order 10842 (a, ${parcel}, customer@example.test)`)
  expect((await db.order.findUniqueOrThrow({ where: { id: orderId } })).trackingMailClaimedAt).toBeNull()
  expect(sendEmail).not.toHaveBeenCalled()

  allow()
  const sent = await sendTracking(delivery, false, undefined, orderId, noon)
  expect(sent).toEqual({ status: 'sent' })
  expect(sendEmail).toHaveBeenCalledTimes(1)
  expect(sendEmail).toHaveBeenCalledWith('customer@example.test', expect.stringContaining('10842'), expect.stringContaining('nærmeste hentested'), expect.objectContaining({
    from: 'Panetti <post@panetti.no>', replyTo: 'post@panetti.no', html: expect.stringContaining('hero.jpg'),
  }))
  const html = vi.mocked(sendEmail).mock.calls[0][3]?.html ?? ''
  expect(anchorsWrappingBlocks(html)).toEqual([])
  expect(await sendTracking(delivery, false, undefined, orderId, noon)).toEqual({ status: 'already-sent' })
  expect(sendEmail).toHaveBeenCalledTimes(1)
  const stored = await db.order.findUniqueOrThrow({ where: { id: orderId } })
  expect(stored.trackingMailReference).toBe(parcel)
  expect(stored.trackingMailSentAt).toBeInstanceOf(Date)

  const record = await db.trackingImport.create({ data: {
    filename: `LTAS_EoD_Exp_Report_2026-06-15_18-00-${id.slice(0, 8)}.xlsx`, source: 'EMAIL', rowsParsed: 1, rowsLinked: 1, rowsUnmatched: 0,
  } })
  importId = record.id
  await db.reportTrackingEmail.create({ data: {
    importId, reference: 'LEDTEK-REPEAT', parcels: [{ piece: parcel, consignment: '' }], nextAttemptAt: new Date('2026-06-15T09:00:00Z'),
  } })
  const again = await processReportMail(Date.now() + 5000, noon)
  expect(again.sent).toBe(0)
  expect((await db.reportTrackingEmail.findFirstOrThrow({ where: { importId } })).result).toBe('already-sent')
})
