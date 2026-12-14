import { expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { xlsxToText } from '../bring/xlsx'
import { extractLongNumbers } from '../bring/parse'
import { xlsxToRows } from '../dhl/sheet'
import { eodDhlRows } from './eod-dhl'
import { isRecentWarehouseReport, matchedOrder, queuesCustomerTracking, reportGroups, trustedReportSender } from './report-tracking'

const HEADERS = ['Datum', 'Antal', 'Order', 'Namn', 'KolliID', 'Sändningsref', 'Levsätt', 'Vikt', 'E-post']
const col = (i: number) => String.fromCharCode(65 + i)

/** A real xlsx, shared strings and all, the shape the warehouse file has. */
function sheet(rows: Record<string, string>[]) {
  const strings: string[] = []
  const idx = (v: string) => {
    const at = strings.indexOf(v)
    return at === -1 ? strings.push(v) - 1 : at
  }
  const cells = (values: string[], r: number) => values.map((v, i) => `<c r="${col(i)}${r}" t="s"><v>${idx(v)}</v></c>`).join('')
  const head = `<row r="1">${cells(HEADERS, 1)}</row>`
  const body = rows.map((row, n) => `<row r="${n + 2}">${cells(HEADERS.map(h => row[h] ?? ''), n + 2)}</row>`).join('')
  return Buffer.from(zipSync({
    'xl/sharedStrings.xml': strToU8(`<sst>${strings.map(s => `<si><t>${s}</t></si>`).join('')}</sst>`),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${head}${body}</sheetData></worksheet>`),
  }))
}

const bringPiece = '473325380000000001'
const dhlPiece = '473325380012345678'
const dhlEmailPiece = '473325380099999999'
const received = new Date('2026-12-10T18:00:00Z')
const filename = 'LTAS_EoD_Exp_Report_2026-12-10_18-00.xlsx'
const spf = { Name: 'Received-SPF', Value: 'pass (selected3pl.se: authorised) receiver=p-pm-inboundg03c-aws-euwest1c; identity=mailfrom; envelope-from="noreply@selected3pl.se";' }
const body = { FromFull: { Email: 'noreply@selected3pl.se' }, Headers: [spf] }

const bringRow = { Datum: '2026-12-10 18:00:00', Antal: '1', Order: 'LEDTEK-012345', Namn: 'Ola Nordmann', KolliID: bringPiece, Sändningsref: '73325380000000001', Levsätt: 'BOXHD_NO', Vikt: '16,4' }
const dhlOrderRow = { ...bringRow, Order: 'Panetti.de Order #15537', Namn: 'Julia Schneider', KolliID: dhlPiece, Sändningsref: '473325380012345670', Levsätt: 'DHL' }
const dhlEmailRow = { ...bringRow, Order: 'warehouse-99', Namn: 'Kari Nordmann', KolliID: dhlEmailPiece, Sändningsref: '', Levsätt: 'DHL_FREIGHT', 'E-post': 'buyer@example.test' }
const badPiece = { ...bringRow, Order: 'LEDTEK-999', KolliID: 'NOT-DIGITS' }

it('queues a customer email only for a fresh LTAS file with a passing SPF result', () => {
  const file = sheet([bringRow, dhlOrderRow])
  expect(isRecentWarehouseReport(filename, received)).toBe(true)
  // Same-day manual name (`LTAS_Eod_Report_YYYYMMDD`) is a current report too.
  expect(isRecentWarehouseReport('LTAS_Eod_Report_20261210.xlsx', received)).toBe(true)
  expect(isRecentWarehouseReport('LTAS_EoD_Exp_Report_2026-12-01_18-00.xlsx', received)).toBe(false)
  expect(trustedReportSender(body)).toBe(true)
  expect(queuesCustomerTracking(filename, body, received)).toBe(true)
  expect(queuesCustomerTracking(filename, { ...body, Headers: [{ ...spf, Value: 'fail' }] }, received)).toBe(false)
  expect(queuesCustomerTracking('notes.txt', body, received)).toBe(false)
  expect(file.byteLength).toBeGreaterThan(0)
})

it('reads the documented columns: LEDTEK groups, digits-only pieces, and 18-digit DHL numbers', () => {
  const file = sheet([bringRow, dhlOrderRow, dhlEmailRow, badPiece, { ...bringRow, Order: '', KolliID: '', Sändningsref: '' }])
  const rows = xlsxToRows(file)
  expect(reportGroups(rows).map(g => g.reference).sort()).toEqual(['LEDTEK-012345', 'LEDTEK-999'])
  const [{ parcels }] = reportGroups(rows.filter(r => r.Order === 'LEDTEK-012345'))
  expect(matchedOrder(parcels, [{ trackingNumber: bringPiece, consignmentId: '73325380000000001', order: { id: 'o', number: '1', shop: { wooUrl: 'https://panetti.no' } }, dismissedAt: null, collectedAt: null, availableAt: null }])).toMatchObject({ id: 'o' })
  const bad = reportGroups(rows.filter(r => r.Order === 'LEDTEK-999'))[0].parcels
  expect(matchedOrder(bad, [])).toBeNull()
  const numbers = extractLongNumbers(xlsxToText(file))
  expect(numbers).toContain(dhlPiece)
  expect(numbers).toContain(bringPiece)
  expect(dhlPiece.startsWith('4733253800')).toBe(true)
  expect(dhlPiece).toHaveLength(18)
})

it('treats a 4733 piece on a delivery-way code as DHL, and leaves the real Bring rows alone', () => {
  const bringWay = { ...bringRow, KolliID: '373325386490146599', Sändningsref: '73325386690827097', Levsätt: '342_NO', Order: '027554' }
  const dhlWay = { ...bringRow, Order: '027999', KolliID: '473325380055555555', Sändningsref: '', Levsätt: '342_SE' }
  const namedBring = { ...dhlWay, Order: 'Panetti.se Order #88', KolliID: '473325380066666666' }
  const namedDhl = { ...bringRow, Order: 'Mazzetti.se Order #12', KolliID: '473325380077777777', Sändningsref: '', Levsätt: '342_SE' }
  const split = eodDhlRows([bringWay, dhlWay, namedBring, namedDhl])
  expect(split.excludedNumbers).not.toContain('373325386490146599')
  expect(split.excludedNumbers).not.toContain('473325380066666666')
  expect(split.excludedNumbers).toEqual(expect.arrayContaining(['473325380055555555', '473325380077777777']))
  expect(split.parcels).toEqual(expect.arrayContaining([
    expect.objectContaining({ trackingNumber: '473325380055555555', site: null, orderNumber: null }),
    expect.objectContaining({ trackingNumber: '473325380077777777', site: 'mazzetti.se', orderNumber: '12' }),
  ]))
})

it('splits DHL rows off the Bring lookup and keeps an order number or an email', () => {
  const rows = xlsxToRows(sheet([bringRow, dhlOrderRow, dhlEmailRow]))
  const split = eodDhlRows(rows)
  expect(split.excludedNumbers).toEqual(expect.arrayContaining([dhlPiece, dhlEmailPiece]))
  expect(split.excludedNumbers).not.toContain(bringPiece)
  expect(split.parcels).toEqual(expect.arrayContaining([
    expect.objectContaining({ trackingNumber: dhlPiece, site: 'panetti.de', orderNumber: '15537' }),
    expect.objectContaining({ trackingNumber: dhlEmailPiece, orderNumber: null, email: 'buyer@example.test' }),
  ]))
})
