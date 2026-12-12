/**
 * Product-aware copy for the panetti.no tracking email.
 *
 * Ported 1:1 from the approved Python (`select_variant`, `copy_for`). SKU first,
 * then Woo product id, because a bundle parent has no SKU and arrives as its
 * product id. Only lines the customer paid for (net > 0) choose the variant.
 */
import catalog from './tracking-catalog.json'

export type ProductKind = 'oven' | 'oven_acc' | 'oven_part' | 'mixer' | 'mixer_acc'

export type CatalogProduct = {
  sku: string
  pid: string
  name: string
  kind: ProductKind
  family: string
  price: number
  short: string | null
  plural: string | null
  img: string | null
  url: string | null
  fits: string | null
  what: string | null
  tiles: string[] | null
}

export type VariantId = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'z'

export type VariantLine = {
  sku?: string | null
  productId?: string | null
  name?: string | null
  qty: number
  /** Line net amount. The sign is all the selector uses: free lines stay in the table as "Inkludert". */
  net: number
}

export type VariantCtx = {
  reason?: string
  product?: CatalogProduct
  qty?: number
  mixer?: CatalogProduct
  families?: string[]
}

type Tile = { file: string; alt: string; title: string; blurb: string; url: string }

const products = catalog.products as CatalogProduct[]
const CATALOG = new Map(products.map(p => [p.sku, p]))
const BY_PID = new Map(products.map(p => [p.pid, p]))
export const TILES = catalog.tiles as Record<string, Tile>
const HERO = catalog.hero as Record<string, { file: string; alt: string }>
const PROMIX_ATT = catalog.promixAtt as Record<string, string>
const MIXER_TILES = catalog.mixerTiles as Record<string, string[]>
const OVEN_TILES = catalog.ovenTiles as string[]
const OVEN_ACC_TILES = catalog.ovenAccTiles as string[]
const PROMIX_POOL = ['promix_blender', 'promix_grinder', 'promix_shredder', 'promix_pasta']

/** Thumbs that exist in the panetti.no upload list. A missing photo falls back to no thumbnail. */
const THUMBS = new Set([
  'product-pizzetta-pro.jpg', 'thumb-brush.jpg', 'thumb-cover.jpg', 'thumb-kit.jpg', 'thumb-primochef.jpg',
  'thumb-primomix-grinder.jpg', 'thumb-primomix-hook.jpg', 'thumb-primomix-whisk.jpg', 'thumb-primomix.jpg',
  'thumb-promix-blender.jpg', 'thumb-promix-grinder.jpg', 'thumb-promix-pasta.jpg', 'thumb-promix.jpg',
  'thumb-spade.jpg', 'thumb-stone.jpg',
])

/**
 * Dedicated single-accessory heroes published under public/trk/.
 * Cover, stone and the PrimoMix / PrimoChef / ProMix attachments that have no
 * hero of their own fall back to the category image a multi-accessory order uses.
 */
const ACC_HEROES = new Set([
  'acc-brush.jpg', 'acc-kit.jpg', 'acc-primomix-grinder.jpg',
  'acc-primomix-whisk.jpg', 'acc-promix-blender.jpg', 'acc-spade.jpg',
])

const NUM: Record<number, string> = { 2: 'To', 3: 'Tre', 4: 'Fire', 5: 'Fem', 6: 'Seks', 7: 'Sju', 8: 'Åtte', 9: 'Ni', 10: 'Ti' }
const EYEBROW = 'Din Panetti er på vei'

export function resolveLine(line: VariantLine): CatalogProduct | null {
  const sku = (line.sku ?? '').trim()
  return CATALOG.get(sku) ?? BY_PID.get(String(line.productId ?? sku)) ?? null
}

export function selectVariant(lines: VariantLine[], orderTotalNet?: number | null): { variant: VariantId; ctx: VariantCtx } {
  // The Python signature takes the order net total and does not use it. Kept so the port stays 1:1.
  void orderTotalNet
  const billable = lines.filter(l => l.net > 0)
  if (!billable.length) return { variant: 'z', ctx: { reason: 'no priced lines' } }
  const resolved = billable.map(l => ({ line: l, product: resolveLine(l) }))
  const unknown = resolved.filter(r => !r.product)
  if (unknown.length) return { variant: 'z', ctx: { reason: 'unknown sku: ' + unknown.map(r => r.line.sku ?? '').join(',') } }
  const grouped = new Map<string, { product: CatalogProduct; qty: number }>()
  for (const { line, product } of resolved) {
    const known = product!
    const row = grouped.get(known.sku) ?? { product: known, qty: 0 }
    row.qty += line.qty
    grouped.set(known.sku, row)
  }
  const rows = [...grouped.values()]
  if (rows.length === 1 && rows[0].qty >= 2) return { variant: 'g', ctx: { product: rows[0].product, qty: rows[0].qty } }
  const ovens = rows.filter(r => r.product.kind === 'oven').map(r => r.product)
  const mixers = rows.filter(r => r.product.kind === 'mixer').map(r => r.product).sort((a, b) => b.price - a.price)
  const ovenAcc = rows.filter(r => r.product.kind === 'oven_acc' || r.product.kind === 'oven_part').map(r => r.product)
  const mixerAcc = rows.filter(r => r.product.kind === 'mixer_acc').map(r => r.product)
  if (ovens.length && mixers.length) return { variant: 'c', ctx: { mixer: mixers[0] } }
  if (ovens.length) return { variant: 'a', ctx: {} }
  if (mixers.length) return { variant: 'b', ctx: { mixer: mixers[0], families: [...new Set(mixers.map(m => m.family))].sort() } }
  if (rows.length === 1) return { variant: 'f', ctx: { product: rows[0].product } }
  if (ovenAcc.length && mixerAcc.length) return { variant: 'h', ctx: {} }
  if (ovenAcc.length) return { variant: 'd', ctx: {} }
  return { variant: 'e', ctx: { families: [...new Set(mixerAcc.map(p => p.family))].sort() } }
}

export type VariantCopy = {
  eyebrow: string
  headline: string
  intro: string
  hero: { file: string; alt: string } | null
  tilesTitle: string | null
  tiles: string[]
}

function heroOf(family: string) {
  return HERO[family] ?? HERO.mixed_acc
}

/** Own `acc-<img>.jpg` when that file exists; otherwise the category hero. Null img keeps the caller's fallback. */
function accessoryHero(product: CatalogProduct): { file: string; alt: string } | null {
  if (!product.img) return null
  const file = `acc-${product.img}.jpg`
  if (ACC_HEROES.has(file)) return { file, alt: product.name }
  if (product.kind === 'oven_acc' || product.kind === 'oven_part') return HERO.oven_acc
  if (product.family === 'promix') return HERO.promix_acc
  return HERO[product.family] ?? HERO.mixed_acc
}

function familyTiles(product: CatalogProduct): string[] {
  if (product.tiles?.length) return product.tiles
  if (product.family === 'pizzetta') return product.kind === 'oven' ? OVEN_TILES : OVEN_ACC_TILES
  return MIXER_TILES[product.family] ?? []
}

function copyForVariant(variant: VariantId, ctx: VariantCtx, carrier: string, nParcels: number): VariantCopy {
  const multi = nParcels > 1
  const sent = multi ? `er sendt med ${carrier} i ${nParcels} pakker` : `er sendt med ${carrier}`
  const follow = multi ? 'Følg dem alle med sporingsnumrene under.' : 'Følg pakken med sporingsnummeret under.'
  if (variant === 'a') return {
    eyebrow: EYEBROW, headline: 'Snart er det pizzakveld', hero: HERO.pizzetta, tilesTitle: 'Forbered den første kvelden',
    intro: `Ordren din har forlatt lageret og ${sent}. Det er ikke lenge til du kan bake din første restaurantpizza hjemme.`,
    tiles: OVEN_TILES,
  }
  if (variant === 'b') {
    const mixer = ctx.mixer!
    const many = (ctx.families?.length ?? 0) > 1
    const name = many ? 'kjøkkenmaskinen' : mixer.short
    const intro = mixer.family === 'primochef' && !many
      ? `Ordren din har forlatt lageret og ${sent}. Det er ikke lenge til du kan dampe, steke og koke i én og samme maskin.`
      : `Ordren din har forlatt lageret og ${sent}. Det er ikke lenge til du kan elte, piske og bake på ordentlig hjemme.`
    return {
      eyebrow: EYEBROW, headline: `Snart står ${name} på kjøkkenbenken`, hero: HERO[mixer.family] ?? HERO.primomix,
      tilesTitle: 'Gjør deg klar til første bruk', intro, tiles: MIXER_TILES[many ? 'primomix' : mixer.family],
    }
  }
  if (variant === 'c') {
    const family = ctx.mixer!.family
    const mt = ({ primomix: 'mix_knead', primochef: 'chef_can', promix: 'guide_tips' } as Record<string, string>)[family]
    return {
      eyebrow: EYEBROW, headline: 'Snart er kjøkkenet ditt komplett', hero: HERO.combo, tilesTitle: 'Kom i gang med begge',
      intro: `Pizzaovnen og kjøkkenmaskinen din ${sent}. ${follow}`,
      tiles: ['guide_start', 'guide_dough', mt],
    }
  }
  if (variant === 'd') return {
    eyebrow: EYEBROW, headline: 'Tilbehøret til ovnen er på vei', hero: HERO.oven_acc, tilesTitle: 'Få mest ut av ovnen',
    intro: `Tilbehøret ditt har forlatt lageret og ${sent}. Snart har du alt du trenger for å ta pizzaen til neste nivå.`,
    tiles: OVEN_ACC_TILES,
  }
  if (variant === 'e') {
    const families = ctx.families ?? []
    const family = families.length === 1 ? families[0] : null
    const hero = family === 'promix' ? HERO.promix_acc : family ? HERO[family] ?? HERO.promix_acc : HERO.promix_acc
    const tiles = family && family !== 'promix' ? MIXER_TILES[family] : family === null ? ['mix_dish', 'mix_knead', 'mix_faq'] : MIXER_TILES.promix
    return {
      eyebrow: EYEBROW, headline: 'Tilbehøret til kjøkkenmaskinen er på vei', hero, tilesTitle: 'Bruk tilbehøret riktig',
      intro: `Tilbehøret ditt har forlatt lageret og ${sent}. Snart kan du bruke kjøkkenmaskinen til enda mer.`,
      tiles,
    }
  }
  if (variant === 'f') {
    const product = ctx.product!
    const head = product.kind === 'oven_part' ? 'Reservedelen din er på vei' : `${product.short} er på vei`
    const fits = product.fits && (product.kind === 'oven_acc' || product.kind === 'mixer_acc') ? ` Passer til ${product.fits}.` : ''
    const hero = accessoryHero(product) ?? heroOf(product.family)
    const who = product.kind === 'oven_part' ? product.name : product.short
    return {
      eyebrow: EYEBROW, headline: head, hero, tilesTitle: product.kind === 'oven_part' ? 'Mens du venter' : 'Bruk det riktig',
      intro: `${who} har forlatt lageret og ${sent}. ${product.what ?? ''}${fits}`.replace('  ', ' ').trim(),
      tiles: familyTiles(product),
    }
  }
  if (variant === 'g') {
    const product = ctx.product!
    const qty = ctx.qty ?? 2
    const word = NUM[qty] ?? String(qty)
    let hero: { file: string; alt: string }
    let tiles: string[]
    let title: string
    if (product.kind === 'oven') { hero = HERO.pizzetta; tiles = OVEN_TILES; title = 'Forbered den første kvelden' }
    else if (product.kind === 'mixer') { hero = HERO[product.family] ?? HERO.mixed_acc; tiles = MIXER_TILES[product.family] ?? []; title = 'Gjør deg klar til første bruk' }
    else {
      hero = accessoryHero(product) ?? HERO.mixed_acc
      tiles = familyTiles(product)
      title = 'Bruk det riktig'
    }
    const named = product.kind === 'mixer' || product.kind === 'oven' ? product.short : product.name
    const followAll = multi ? 'Følg alle pakkene med sporingsnumrene under.' : 'Følg pakken med sporingsnummeret under.'
    return {
      eyebrow: EYEBROW, headline: `${word} ${product.plural} er på vei`, hero, tilesTitle: title, tiles,
      intro: `Ordren din med ${qty} stk. ${named} ${sent}. ${followAll}`,
    }
  }
  if (variant === 'h') return {
    eyebrow: EYEBROW, headline: 'Tilbehøret ditt er på vei', hero: HERO.mixed_acc, tilesTitle: 'Kom i gang',
    intro: `Tilbehøret til ovnen og kjøkkenmaskinen din ${sent}. ${follow}`,
    tiles: ['guide_tips', 'help_stone', 'mix_dish'],
  }
  return {
    eyebrow: 'Pakken din er på vei', headline: 'Bestillingen din er på vei', hero: null, tilesTitle: null, tiles: [],
    intro: `Ordren din har forlatt lageret og ${sent}. Følg pakken med sporingsnummeret under.`,
  }
}

/** ProMix tiles are the shop's own product pages, so the attachment just bought is left out. */
export function copyFor(variant: VariantId, ctx: VariantCtx, carrier = 'Bring', nParcels = 1, bought: string[] = []): VariantCopy {
  const copy = copyForVariant(variant, ctx, carrier, nParcels)
  const promixValues = new Set(Object.values(PROMIX_ATT))
  if (copy.tiles.some(t => promixValues.has(t))) {
    const own = new Set(bought.filter(sku => sku in PROMIX_ATT).map(sku => PROMIX_ATT[sku]))
    copy.tiles = PROMIX_POOL.filter(t => !own.has(t)).slice(0, 3)
  }
  return copy
}

export function thumbFor(product: CatalogProduct | null): string | null {
  if (!product) return null
  if (product.kind === 'oven' || product.kind === 'mixer') {
    const file = product.family === 'pizzetta' ? 'product-pizzetta-pro.jpg' : `thumb-${product.family}.jpg`
    return THUMBS.has(file) ? file : null
  }
  const file = product.img ? `thumb-${product.img}.jpg` : null
  return file && THUMBS.has(file) ? file : null
}

export function tileByKey(key: string): Tile | undefined {
  return TILES[key]
}
