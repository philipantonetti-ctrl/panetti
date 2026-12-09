import { expect, it } from 'vitest'
import { reportGroups, trustedReportSender, matchedOrder } from './report-tracking'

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
