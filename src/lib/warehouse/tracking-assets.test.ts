import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import catalog from './tracking-catalog.json'
import selection from './selection-panetti-no.json'
import { renderPremiumTrackingEmail, type PremiumLine } from './tracking-mail-premium'
import { copyFor, selectVariant, type CatalogProduct, type VariantLine } from './tracking-variants'

const VAT = 1.25
const BASE = 'https://panetti.vercel.app/trk/trk-'
const TRK = join(__dirname, '../../../public/trk')

/** Modules that choose or embed a panetti.no tracking-email image. */
const SOURCES = [
  'tracking-variants.ts',
  'tracking-catalog.json',
  'tracking-mail-premium.ts',
  'tracking-email-template.ts',
  'tracking-mail-shop.ts',
  'tracking-copy.ts',
  'tracking-shops.ts',
  'selection-panetti-no.json',
]

const products = catalog.products as CatalogProduct[]

/**
 * Single-accessory heroes that were never published. Each order uses the
 * category image already used when several accessories of that family ship together.
 * PPP-ST-001 is the spare stone; it shares acc-stone.jpg with PANPIZSTO.
 */
const CATEGORY_HERO: Record<string, string> = {
  PANPIZPROCOV: 'hero-oven-acc.jpg',
  PANPIZSTO: 'hero-oven-acc.jpg',
  'PPP-ST-001': 'hero-oven-acc.jpg',
  PANPRIMIXKNEAD: 'hero-primomix.jpg',
  PANPRIMIXBEATER: 'hero-primomix.jpg',
  PANSTASALMAK: 'hero-primomix.jpg',
  'PC-CK-BOWL': 'hero-primochef.jpg',
  PRIMIXPROMEAGRI: 'hero-promix-acc.jpg',
  PRIMIXPROPASMAK: 'hero-promix-acc.jpg',
  PRIMIXPROSALSHR: 'hero-promix-acc.jpg',
}

const UNPUBLISHED = [
  'acc-cover.jpg',
  'acc-stone.jpg',
  'acc-primomix-hook.jpg',
  'acc-primomix-beater.jpg',
  'acc-primomix-shredder.jpg',
  'acc-primochef-bowl.jpg',
  'acc-promix-grinder.jpg',
  'acc-promix-pasta.jpg',
  'acc-promix-shredder.jpg',
]

function lineFor(product: CatalogProduct, qty: number): PremiumLine {
  const gross = product.price > 0 ? product.price : 100
  return { sku: product.sku, productId: product.pid, name: product.name, qty, net: gross * qty / VAT, gross }
}

function render(lines: PremiumLine[]) {
  return renderPremiumTrackingEmail({
    lines, orderNumber: '1', orderTotal: lines.reduce((sum, line) => sum + line.gross * line.qty, 0),
    orderDate: new Date('2026-12-08T12:00:00Z'), address: ['Ola Nordmann'], firstName: 'Ola',
    parcels: ['473325380100010001'], assetBase: BASE,
  })
}

function heroFile(lines: VariantLine[]) {
  const chosen = selectVariant(lines)
  return copyFor(chosen.variant, chosen.ctx, 'Bring', 1, lines.map(line => line.sku ?? '')).hero?.file ?? null
}

function literalAssets() {
  const found = new Set<string>()
  for (const name of SOURCES) {
    const source = readFileSync(join(__dirname, name), 'utf8')
    for (const match of source.matchAll(/(?<![\w/.-])([\w.-]+\.(?:jpe?g|png))(?![\w.-])/g)) found.add(match[1])
  }
  return found
}

function renderedAssets(html: string) {
  const prefix = BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return [...html.matchAll(new RegExp(`${prefix}([\\w.-]+\\.(?:jpe?g|png))`, 'g'))].map(match => match[1])
}

it('uses a published category hero for every single accessory that has no photo', () => {
  for (const [sku, file] of Object.entries(CATEGORY_HERO)) {
    const product = products.find(item => item.sku === sku)
    expect(product, sku).toBeTruthy()
    for (const qty of [1, 2]) {
      const line = lineFor(product!, qty)
      expect(heroFile([line]), `${sku} x${qty}`).toBe(file)
      const html = render([line]).html
      expect(html, `${sku} x${qty}`).toContain(`${BASE}${file}`)
      for (const missing of UNPUBLISHED) expect(html, `${sku} x${qty}`).not.toContain(missing)
    }
  }
})

it('every asset the panetti.no tracking email can reference exists under public/trk', () => {
  const referenced = literalAssets()
  expect(referenced.size).toBeGreaterThan(10)

  for (const product of products) {
    for (const qty of [1, 2]) {
      referenced.add(heroFile([lineFor(product, qty)]) ?? '')
      for (const file of renderedAssets(render([lineFor(product, qty)]).html)) referenced.add(file)
    }
  }

  for (const sample of selection) {
    const lines: PremiumLine[] = (sample.lines as [string, number, number][]).map(([label, qty, gross]) => {
      const bundle = /^\(no sku\) pid (\d+)$/.exec(label)
      return { sku: bundle ? '' : label, productId: bundle?.[1] ?? '', name: label, qty, net: gross * qty / VAT, gross }
    })
    for (const file of renderedAssets(render(lines).html)) referenced.add(file)
  }

  referenced.delete('')
  const missing = [...referenced].filter(file => !existsSync(join(TRK, `trk-${file}`))).sort()
  expect(missing, 'tracking email references a file that is not in public/trk').toEqual([])
  for (const file of UNPUBLISHED) expect(referenced.has(file), file).toBe(false)
})
