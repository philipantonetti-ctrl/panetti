import { expect, it } from 'vitest'
import { isRecentWarehouseReport, reportGroups, trustedReportSender, matchedOrder } from './report-tracking'

const header = { Name: 'Received-SPF', Value: 'pass (selected3pl.se: authorised) receiver=p-pm-inboundg03c-aws-euwest1c; identity=mailfrom; envelope-from="noreply@Selected3pl.se";' }
const email = { FromFull: { Email: 'noreply@selected3pl.se' }, Headers: [header] }
it('checks the warehouse sender against the first receiving-server SPF result', () => {
  expect(trustedReportSender(email)).toBe(true)
  expect(trustedReportSender({ ...email, Headers: [{ ...header, Value: 'fail' }, header] })).toBe(false)
  expect(trustedReportSender({ ...email, Headers: [] })).toBe(false)
  expect(trustedReportSender({ ...email, FromFull: { Email: 'elsewhere@example.com' } })).toBe(false)
})
const pieces = ['001100220033004401','001100220033004402']
const shipment = '00110022003300440'
const rows = pieces.map(piece => ({ Order: 'LEDTEK-012345', KolliID: piece, Sändningsref: shipment }))
it('keeps one reference across both parcel rows and ignores the footer', () => {
  expect(reportGroups([...rows, { Order: '', KolliID: '', Sändningsref: '' }])).toEqual([
    { reference: 'LEDTEK-012345', parcels: pieces.map(piece => ({ piece, consignment: shipment })) },
  ])
})
const order = { id: 'one', number: '100', shop: { wooUrl: 'https://panetti.no' } }
const links = pieces.map(trackingNumber => ({ trackingNumber, consignmentId: shipment, order, dismissedAt: null, collectedAt: null, availableAt: null }))
it('requires all pieces to agree on the order before notifying', () => {
  const [{ parcels }] = reportGroups(rows)
  expect(matchedOrder(parcels, links)).toEqual(order)
  expect(matchedOrder(parcels, [links[0]])).toBeNull()
  expect(matchedOrder(parcels, [links[0], { ...links[1], order: null }])).toBeNull()
  expect(matchedOrder(parcels, [links[0], { ...links[1], order: { ...order, id: 'two' } }])).toBeNull()
  expect(matchedOrder(parcels, links.map(l => ({ ...l, collectedAt: new Date() })))).toBeNull()
})

const now = new Date('2026-12-14T16:00:05Z') // the automated 18:00 (Oslo) send, received a few seconds later
it('accepts the real report filenames, and still rejects stale or foreign ones', () => {
  expect(isRecentWarehouseReport('LTAS_EoD_Exp_Report.xlsx', now)).toBe(true) // automated daily file, undated
  expect(isRecentWarehouseReport('LTAS_EoD_Exp_Report_2026-12-14_18-00.xlsx', now)).toBe(true)
  expect(isRecentWarehouseReport('LTAS_EoD_Exp_Report_2026-12-01_18-00.xlsx', now)).toBe(false)
  expect(isRecentWarehouseReport('LTAS_Eod_Report_20261213.xlsx', now)).toBe(true)
  expect(isRecentWarehouseReport('LTAS_Eod_Report_20260811.xlsx', now)).toBe(false) // old manual file
  expect(isRecentWarehouseReport('invoice.xlsx', now)).toBe(false)
  expect(isRecentWarehouseReport('LTAS_EoD_Exp_Report.xlsx.exe', now)).toBe(false)
  expect(isRecentWarehouseReport('xLTAS_EoD_Exp_Report.xlsx', now)).toBe(false)
})
// Row shapes copied from the real 18 Aug report: Order is the warehouse counter, Levsätt `342_NO`.
const realRows = [
  { Datum: '2026-12-14', Antal: '1', Order: '027554', Namn: 'Kari Nordmann', KolliID: '373325386490146599', Sändningsref: '73325386690827097', Levsätt: '342_NO', Vikt: '16,500000' },
  { Datum: '2026-12-14', Antal: '1', Order: '027555', Namn: 'Ola Nordmann', KolliID: '373325386490146601', Sändningsref: '73325386690827101', Levsätt: '342_NO', Vikt: '2,100000' },
  { Datum: '2026-12-14', Antal: '1', Order: '027555', Namn: 'Ola Nordmann', KolliID: '373325386490146602', Sändningsref: '73325386690827101', Levsätt: '342_NO', Vikt: '3,000000' },
  { Datum: '', Antal: '', Order: '', Namn: '', KolliID: '', Sändningsref: '', Levsätt: '', Vikt: '' },
]
it('groups a real report by the warehouse counter, prefixed as the LEDTEK sender reference', () => {
  expect(reportGroups(realRows)).toEqual([
    { reference: 'LEDTEK-027554', parcels: [{ piece: '373325386490146599', consignment: '73325386690827097' }] },
    { reference: 'LEDTEK-027555', parcels: [
      { piece: '373325386490146601', consignment: '73325386690827101' },
      { piece: '373325386490146602', consignment: '73325386690827101' },
    ] },
  ])
})
it('treats LEDTEK-027555 and 027555 as the same shipment, and ignores text order cells', () => {
  expect(reportGroups([
    { ...realRows[1], Order: 'LEDTEK-027555' }, { ...realRows[2], Order: 'ledtek-027555' },
    { ...realRows[0], Order: 'Panetti.de Order #15537' },
  ])).toEqual([{ reference: 'LEDTEK-027555', parcels: [
    { piece: '373325386490146601', consignment: '73325386690827101' },
    { piece: '373325386490146602', consignment: '73325386690827101' },
  ] }])
})
