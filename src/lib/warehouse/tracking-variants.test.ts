import { expect, it } from 'vitest'
import selection from './selection-panetti-no.json'
import { anchorsWrappingBlocks, renderPremiumTrackingEmail, type PremiumLine } from './tracking-mail-premium'
import { copyFor, resolveLine, selectVariant, tileByKey, type VariantLine } from './tracking-variants'

const VAT = 1.25
const BASE = 'https://panetti.no/wp-content/uploads/2026/12/trk-'

function linesOf(raw: [string, number, number][]): { select: VariantLine[]; premium: PremiumLine[]; bought: string[] } {
  const select: VariantLine[] = []
  const premium: PremiumLine[] = []
  const bought: string[] = []
  for (const [label, qty, gross] of raw) {
    const bundle = /^\(no sku\) pid (\d+)$/.exec(label)
    const sku = bundle ? '' : label
    const productId = bundle?.[1] ?? ''
    const net = gross * qty / VAT
    const probe = { sku, productId, qty, net }
    const known = resolveLine(probe)
    const name = known?.name ?? label
    select.push(probe)
    premium.push({ ...probe, name, gross })
    if (net > 0 && known) bought.push(known.sku)
  }
  return { select, premium, bought }
}

it.each(selection)('selects variant $sample ($note)', sample => {
  const { select, bought } = linesOf(sample.lines as [string, number, number][])
  const chosen = selectVariant(select)
  expect(chosen.variant).toBe(sample.variant)
  const copy = copyFor(chosen.variant, chosen.ctx, 'Bring', 1, bought)
  expect(copy.headline).toBe(sample.headline)
  expect(copy.hero?.file ?? null).toBe(sample.hero)
  expect(copy.tiles.map(key => tileByKey(key)?.url)).toEqual(sample.tiles)
})

it('keeps a block element out of every link for every panetti.no sample', () => {
  for (const sample of selection) {
    const { premium } = linesOf(sample.lines as [string, number, number][])
    const mail = renderPremiumTrackingEmail({
      lines: premium, orderNumber: sample.order, orderTotal: premium.reduce((sum, l) => sum + l.gross * l.qty, 0),
      orderDate: new Date('2026-12-08T12:00:00Z'), address: ['Ola Nordmann', 'Storgata 1', '0155 Oslo', 'Norge'],
      firstName: 'Ola', parcels: ['473325380100010001'], assetBase: BASE,
    })
    expect(anchorsWrappingBlocks(mail.html), sample.sample).toEqual([])
    expect(mail.html).toContain('nærmeste hentested')
    expect(mail.html).toContain('Leveringsadresse')
    expect(mail.html).toContain(`${BASE}logo-white.png`)
    expect(mail.variant).toBe(sample.variant)
    if (sample.hero) expect(mail.html).toContain(`${BASE}${sample.hero}`)
    else expect(mail.html).not.toContain('class="hero-img"')
    if (premium.some(line => line.gross === 0)) expect(mail.html).toContain('Inkludert')
  }
})
