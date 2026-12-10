import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { zipSync, strToU8 } from 'fflate'

const resolveConsignments = vi.fn()
vi.mock('./consignments', () => ({ resolveConsignments: (...a: unknown[]) => resolveConsignments(...a) }))

const { db } = await import('../db')
const { importWarehouseFile } = await import('./import')
const { encryptSecret } = await import('../secrets')

const TAG = '[eod-dhl-' + randomUUID().slice(0, 8) + ']'
const DHL_ORDER = '473325380011111111'
const DHL_EMAIL = '473325380022222222'
const BRING = '473325380033333333'
const HEADERS = ['Datum', 'Antal', 'Order', 'Namn', 'KolliID', 'Sändningsref', 'Levsätt', 'Vikt', 'E-post']
const col = (i: number) => String.fromCharCode(65 + i)

function sheet(rows: Record<string, string>[]) {
  const strings: string[] = []
  const idx = (v: string) => (strings.indexOf(v) === -1 ? strings.push(v) - 1 : strings.indexOf(v))
  const cells = (values: string[], r: number) => values.map((v, i) => `<c r="${col(i)}${r}" t="s"><v>${idx(v)}</v></c>`).join('')
  const head = `<row r="1">${cells(HEADERS, 1)}</row>`
  const body = rows.map((row, n) => `<row r="${n + 2}">${cells(HEADERS.map(h => row[h] ?? ''), n + 2)}</row>`).join('')
  return Buffer.from(zipSync({
    'xl/sharedStrings.xml': strToU8(`<sst>${strings.map(s => `<si><t>${s}</t></si>`).join('')}</sst>`),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${head}${body}</sheetData></worksheet>`),
  }))
}

const base = { Datum: '2026-12-10 18:00:00', Antal: '1', Sändningsref: '', Vikt: '18', 'E-post': '' }
let shopId = ''

beforeAll(async () => {
  await db.deliveryConfig.upsert({
    where: { id: 'singleton' },
    create: { id: 'singleton', bringApiUid: 'test@example.test', bringApiKey: encryptSecret('test-key'), bringClientUrl: 'https://example.test/' },
    update: { bringApiUid: 'test@example.test', bringApiKey: encryptSecret('test-key'), bringClientUrl: 'https://example.test/' },
  })
  const shop = await db.shop.create({ data: {
    name: `Panetti Germany ${TAG}`, currency: 'EUR', wooUrl: 'https://panetti.de', deliveryTrackingFrom: new Date('2020-01-01'),
  } })
  shopId = shop.id
  await db.order.create({ data: {
    shopId, externalId: 'de-15537', number: '15537', placedAt: new Date(), status: 'processing', currency: 'EUR',
    grossSales: 100, discountTotal: 0, netSales: 100, shippingCharged: 0, taxTotal: 0, total: 100, customerEmail: 'julia@example.test',
  } })
  await db.order.create({ data: {
    shopId, externalId: 'de-mail', number: '15538', placedAt: new Date(), status: 'processing', currency: 'EUR',
    grossSales: 100, discountTotal: 0, netSales: 100, shippingCharged: 0, taxTotal: 0, total: 100,
    customerEmail: `buyer-${TAG}@example.test`,
  } })
})

afterAll(async () => {
  await db.shipment.deleteMany({ where: { trackingNumber: { in: [DHL_ORDER, DHL_EMAIL, BRING, '473325380044444444', '73325380033333331'] } } })
  await db.trackingImport.deleteMany({ where: { filename: { contains: TAG } } })
  if (shopId) await db.shop.delete({ where: { id: shopId } }).catch(() => {})
})

it('links a DHL end-of-day row by order number and never asks Bring about it', async () => {
  resolveConsignments.mockResolvedValue({ consignments: [], unresolved: [] })
  const file = sheet([{ ...base, Order: 'Panetti.de Order #15537', Namn: 'Julia Schneider', KolliID: DHL_ORDER, Levsätt: 'DHL' }])
  const result = await importWarehouseFile(file, `LTAS_EoD_Exp_Report_2026-12-10_18-00-${TAG}.xlsx`, 'EMAIL')
  const asked = resolveConsignments.mock.calls.flatMap(call => call[1] as string[])
  expect(asked).not.toContain(DHL_ORDER)
  expect(result.linked).toBe(1)
  const row = await db.shipment.findUniqueOrThrow({ where: { trackingNumber: DHL_ORDER } })
  expect(row.carrier).toBe('DHL')
  expect(row.linkSource).toBe('EOD_ORDER')
  expect(row.orderId).toBeTruthy()
})

it('links a DHL row by customer email when the order number is not in the file', async () => {
  resolveConsignments.mockResolvedValue({ consignments: [], unresolved: [] })
  const email = `buyer-${TAG}@example.test`
  const file = sheet([{ ...base, Order: 'warehouse-99', Namn: 'Kari', KolliID: DHL_EMAIL, Levsätt: 'DHL_FREIGHT', 'E-post': email }])
  await importWarehouseFile(file, `LTAS_EoD_Exp_Report_2026-12-10_19-00-${TAG}.xlsx`, 'EMAIL')
  const asked = resolveConsignments.mock.calls.flatMap(call => call[1] as string[])
  expect(asked).not.toContain(DHL_EMAIL)
  const row = await db.shipment.findUniqueOrThrow({ where: { trackingNumber: DHL_EMAIL } })
  expect(row.carrier).toBe('DHL')
  expect(row.linkSource).toBe('EOD_EMAIL')
  expect(row.recipientEmail).toBe(email)
})

it('still asks Bring about a Bring row in the same file, and not about the DHL piece', async () => {
  resolveConsignments.mockResolvedValue({ consignments: [], unresolved: [{ number: BRING, reason: 'Bring has no parcel with this number' }] })
  const file = sheet([
    { ...base, Order: 'LEDTEK-4242', Namn: 'Ola', KolliID: BRING, Sändningsref: '73325380033333331', Levsätt: 'BOXHD_NO' },
    { ...base, Order: 'Mazzetti.no Order #90', Namn: 'Ingrid', KolliID: '473325380044444444', Levsätt: 'DHL' },
  ])
  await importWarehouseFile(file, `LTAS_EoD_Exp_Report_2026-12-10_20-00-${TAG}.xlsx`, 'EMAIL')
  const asked = resolveConsignments.mock.calls.flatMap(call => call[1] as string[])
  expect(asked).toContain(BRING)
  expect(asked).not.toContain('473325380044444444')
  await db.shipment.deleteMany({ where: { trackingNumber: { in: [BRING, '473325380044444444', '73325380033333331'] } } })
})
