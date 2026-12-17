import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '../db'
import { sendTracking } from './send-tracking'
import { processReportMail } from './process-report-mail'

vi.mock('../db', () => ({ db: { reportTrackingEmail: { findMany: vi.fn(), updateMany: vi.fn() }, shipment: { findMany: vi.fn() } } }))
vi.mock('./send-tracking', async original => ({ ...await original<typeof import('./send-tracking')>(), sendTracking: vi.fn() }))
const job = { id: '1', reference: 'LEDTEK-012345', nextAttemptAt: new Date(), createdAt: new Date(), parcels: [{ piece: '01234', consignment: '03567' }] }
const link = { trackingNumber: '01234', order: { id: 'o', number: '00123', shop: { wooUrl: 'https://mazzetti.no' } } }
const run = () => processReportMail(Date.now() + 5000)
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(db.reportTrackingEmail.findMany).mockResolvedValue([job] as never)
  vi.mocked(db.reportTrackingEmail.updateMany).mockResolvedValue({ count: 1 })
  vi.mocked(db.shipment.findMany).mockResolvedValue([link] as never)
  vi.mocked(sendTracking).mockResolvedValue({ status: 'sent' })
})
it('passes the shared reference and matched order through the duplicate-protected sender', async () => {
  expect(await run()).toEqual({ processed: 1, sent: 1, skipped: [] })
  expect(sendTracking).toHaveBeenCalledWith({ shop: 'mazzetti.no', reference: '01234', orderNumber: '00123', carrier: 'DHL', parcels: ['01234'] }, false, undefined, 'o', expect.any(Date))
  expect(db.reportTrackingEmail.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { result: 'sent', nextAttemptAt: null } }))
})
it('rechecks an unmatched parcel later and processes it after it links', async () => {
  vi.mocked(db.shipment.findMany).mockResolvedValueOnce([])
  expect((await run()).sent).toBe(0)
  expect(db.reportTrackingEmail.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ nextAttemptAt: expect.any(Date) }) }))
  expect((await run()).sent).toBe(1)
  expect(sendTracking).toHaveBeenCalledTimes(1)
})
it('skips a job claimed by a concurrent worker', async () => {
  vi.mocked(db.reportTrackingEmail.updateMany).mockResolvedValueOnce({ count: 0 })
  expect(await run()).toEqual({ processed: 0, sent: 0, skipped: [] })
  expect(sendTracking).not.toHaveBeenCalled()
})

it('counts a skip by reason and removes the customer email', async () => {
  vi.mocked(sendTracking).mockResolvedValue({
    status: 'dry-run',
    reason: 'would send to order 00123 (plain, 01234, buyer@example.test)',
  })
  expect(await run()).toEqual({
    processed: 1,
    sent: 0,
    skipped: [{ reason: 'would send to order 00123 (plain, 01234, [redacted])', count: 1 }],
  })
})
