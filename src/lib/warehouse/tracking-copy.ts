/**
 * Words for every shop's tracking email except the approved panetti.no letter,
 * which stays in tracking-variants.ts and tracking-mail-premium.ts.
 *
 * Tile links are pages that exist on that shop. The help centre only has
 * Norwegian, so a Swedish or German email never points there.
 */
import type { VariantCtx, VariantId } from './tracking-variants'
import type { TrackingLanguage } from './tracking-shops'

export type MailWords = {
  eyebrow: string
  headline: string
  intro: string
  tilesTitle: string | null
  heroAlt: string
}

type Chrome = {
  subject: (order: string) => string
  greeting: (name: string | null) => string
  included: string
  qty: string
  total: string
  trackOne: string
  trackMany: string
  trackBtn: string
  carrier: string
  yourOrder: string
  address: string
  orderNo: string
  help: string
  helpNoAddress: string
  steps: [string, string, string, string]
  stepsAlt: string
  waiting: string
  statusBring: string
  statusDhl: string
  preheader: (headline: string, carrier: string) => string
}

const sent = (language: TrackingLanguage, carrier: string, n: number) => {
  const many = n > 1
  if (language === 'sv') return many ? `har lämnat lagret och skickats med ${carrier} i ${n} paket` : `har lämnat lagret och skickats med ${carrier}`
  if (language === 'da') return many ? `har forladt lageret og er sendt med ${carrier} i ${n} pakker` : `har forladt lageret og er sendt med ${carrier}`
  if (language === 'fi') return many ? `on lähtenyt varastolta, ja ${carrier} kuljettaa sen ${n} paketissa` : `on lähtenyt varastolta ja lähetetty ${carrier === 'Bring' ? 'Bringillä' : 'DHL:llä'}`
  if (language === 'de') return many ? `hat das Lager verlassen und ist mit ${carrier} in ${n} Paketen unterwegs` : `hat das Lager verlassen und ist mit ${carrier} unterwegs`
  return many ? `har forlatt lageret og er sendt med ${carrier} i ${n} pakker` : `har forlatt lageret og er sendt med ${carrier}`
}

const follow = (language: TrackingLanguage, n: number) => {
  const many = n > 1
  if (language === 'sv') return many ? 'Följ alla paketen med spårningsnumren nedan.' : 'Följ paketet med spårningsnumret nedan.'
  if (language === 'da') return many ? 'Følg alle pakkerne med sporingsnumrene nedenfor.' : 'Følg pakken med sporingsnummeret nedenfor.'
  if (language === 'fi') return many ? 'Seuraa kaikkia paketteja alla olevilla seurantanumeroilla.' : 'Seuraa pakettia alla olevalla seurantanumerolla.'
  if (language === 'de') return many ? 'Verfolge alle Pakete mit den Sendungsnummern unten.' : 'Verfolge das Paket mit der Sendungsnummer unten.'
  return many ? 'Følg alle pakkene med sporingsnumrene under.' : 'Følg pakken med sporingsnummeret under.'
}

export const CHROME: Record<TrackingLanguage, Chrome> = {
  nb: {
    subject: n => `Pakken din er på vei! (ordre #${n})`,
    greeting: name => name ? `Hei ${name},` : 'Hei,',
    included: 'Inkludert', qty: 'Antall', total: 'Totalt',
    trackOne: 'Sporingsnummer', trackMany: 'Sporingsnumre (flere pakker)', trackBtn: 'Spor pakken',
    carrier: 'Transportør', yourOrder: 'Din ordre', address: 'Leveringsadresse', orderNo: 'Ordrenr.',
    help: 'Spørsmål? Svar på denne e-posten eller kontakt oss på',
    helpNoAddress: 'Spørsmål? Svar på denne e-posten, så svarer vi deg.',
    steps: ['Bestilt', 'Pakket', 'Sendt', 'Levert'],
    stepsAlt: 'Bestilt, pakket, sendt. Levert gjenstår.',
    waiting: 'Mens du venter',
    statusBring: 'Bring leverer vanligvis til nærmeste hentested. Du får beskjed fra Bring når pakken er klar til henting.',
    statusDhl: 'DHL kjører pakken hjem til deg. Du får beskjed fra DHL når den er ute til levering.',
    preheader: (headline, carrier) => `${headline}. Spor pakken – ${carrier}.`,
  },
  sv: {
    subject: n => `Ditt paket är på väg! (order #${n})`,
    greeting: name => name ? `Hej ${name},` : 'Hej,',
    included: 'Ingår', qty: 'Antal', total: 'Totalt',
    trackOne: 'Spårningsnummer', trackMany: 'Spårningsnummer (flera paket)', trackBtn: 'Spåra paketet',
    carrier: 'Transportör', yourOrder: 'Din order', address: 'Leveransadress', orderNo: 'Ordernr.',
    help: 'Frågor? Svara på det här mejlet eller kontakta oss på',
    helpNoAddress: 'Frågor? Svara på det här mejlet, så hör vi av oss.',
    steps: ['Beställd', 'Packad', 'Skickad', 'Levererad'],
    stepsAlt: 'Beställd, packad, skickad. Levererad återstår.',
    waiting: 'Medan du väntar',
    statusBring: 'Bring lämnar vanligtvis paketet på närmaste utlämningsställe. Du får besked från Bring när det går att hämta.',
    statusDhl: 'DHL kör paketet hem till dig. Du får besked från DHL när det är ute för leverans.',
    preheader: (headline, carrier) => `${headline}. Spåra paketet – ${carrier}.`,
  },
  da: {
    subject: n => `Din pakke er på vej! (ordre #${n})`,
    greeting: name => name ? `Hej ${name},` : 'Hej,',
    included: 'Inkluderet', qty: 'Antal', total: 'I alt',
    trackOne: 'Sporingsnummer', trackMany: 'Sporingsnumre (flere pakker)', trackBtn: 'Spor pakken',
    carrier: 'Transportør', yourOrder: 'Din ordre', address: 'Leveringsadresse', orderNo: 'Ordrenr.',
    help: 'Spørgsmål? Svar på denne mail eller kontakt os på',
    helpNoAddress: 'Spørgsmål? Svar på denne mail, så vender vi tilbage.',
    steps: ['Bestilt', 'Pakket', 'Sendt', 'Leveret'],
    stepsAlt: 'Bestilt, pakket, sendt. Leveret mangler.',
    waiting: 'Mens du venter',
    statusBring: 'Bring leverer som regel til nærmeste afhentningssted. Du får besked fra Bring, når pakken er klar til afhentning.',
    statusDhl: 'DHL kører pakken hjem til dig. Du får besked fra DHL, når den er ude til levering.',
    preheader: (headline, carrier) => `${headline}. Spor pakken – ${carrier}.`,
  },
  fi: {
    subject: n => `Pakettisi on matkalla! (tilaus #${n})`,
    greeting: name => name ? `Hei ${name},` : 'Hei,',
    included: 'Sisältyy', qty: 'Kpl', total: 'Yhteensä',
    trackOne: 'Seurantanumero', trackMany: 'Seurantanumerot (useita paketteja)', trackBtn: 'Seuraa pakettia',
    carrier: 'Kuljetusyhtiö', yourOrder: 'Tilauksesi', address: 'Toimitusosoite', orderNo: 'Tilausnro',
    help: 'Kysyttävää? Vastaa tähän viestiin tai kirjoita osoitteeseen',
    helpNoAddress: 'Kysyttävää? Vastaa tähän viestiin, niin palaamme asiaan.',
    steps: ['Tilattu', 'Pakattu', 'Lähetetty', 'Toimitettu'],
    stepsAlt: 'Tilattu, pakattu, lähetetty. Toimitus on vielä edessä.',
    waiting: 'Sillä aikaa',
    statusBring: 'Bring vie paketin yleensä lähimpään noutopisteeseen. Saat Bringiltä viestin, kun paketti on noudettavissa.',
    statusDhl: 'DHL tuo paketin kotiovellesi. Saat DHL:ltä viestin, kun se on jakelussa.',
    preheader: (headline, carrier) => `${headline}. Seuraa pakettia – ${carrier}.`,
  },
  de: {
    subject: n => `Dein Paket ist unterwegs! (Bestellung #${n})`,
    greeting: name => name ? `Hallo ${name},` : 'Hallo,',
    included: 'Inklusive', qty: 'Anzahl', total: 'Gesamt',
    trackOne: 'Sendungsnummer', trackMany: 'Sendungsnummern (mehrere Pakete)', trackBtn: 'Sendung verfolgen',
    carrier: 'Versanddienst', yourOrder: 'Deine Bestellung', address: 'Lieferadresse', orderNo: 'Bestellnr.',
    help: 'Fragen? Antworte auf diese E-Mail oder schreib uns an',
    helpNoAddress: 'Fragen? Antworte auf diese E-Mail, wir melden uns.',
    steps: ['Bestellt', 'Gepackt', 'Unterwegs', 'Zugestellt'],
    stepsAlt: 'Bestellt, gepackt, unterwegs. Die Zustellung steht noch aus.',
    waiting: 'Während du wartest',
    statusBring: 'Bring stellt das Paket in der Regel an der nächsten Abholstation zu. Du bekommst Bescheid von Bring, sobald es abholbereit ist.',
    statusDhl: 'DHL liefert das Paket zu dir nach Hause. Du bekommst Bescheid von DHL, sobald es in der Zustellung ist.',
    preheader: (headline, carrier) => `${headline}. Sendung verfolgen – ${carrier}.`,
  },
}

const MAZZETTI_SUBJECT: Record<TrackingLanguage, (order: string) => string> = {
  nb: n => `Massasjestolen din er på vei! (ordre #${n})`,
  sv: n => `Din massagestol är på väg! (order #${n})`,
  da: n => `Din massagestol er på vej! (ordre #${n})`,
  fi: n => `Hierontatuolisi on matkalla! (tilaus #${n})`,
  de: n => `Dein Massagesessel ist unterwegs! (Bestellung #${n})`,
}

export function mazzettiSubject(language: TrackingLanguage, order: string) {
  return MAZZETTI_SUBJECT[language](order)
}

function nameOf(ctx: VariantCtx, lineName: string | null) {
  const product = ctx.product ?? ctx.mixer
  if (product?.short && /^(Pizzetta Pro|PrimoMix|PrimoChef|ProMix)$/.test(product.short)) return product.short
  return lineName?.trim() || product?.name || ''
}

export function panettiWords(language: TrackingLanguage, variant: VariantId, ctx: VariantCtx, carrier: string, n: number, lineName: string | null): MailWords {
  const gone = sent(language, carrier, n)
  const track = follow(language, n)
  const who = nameOf(ctx, lineName)
  const qty = ctx.qty ?? 2
  if (language === 'sv') return swedish(variant, ctx, gone, track, who, qty)
  if (language === 'da') return danish(variant, ctx, gone, track, who, qty)
  if (language === 'fi') return finnish(variant, ctx, gone, track, who, qty)
  if (language === 'de') return german(variant, ctx, gone, track, who, qty)
  return norwegian(variant, gone, track, who, qty)
}

function norwegian(variant: VariantId, gone: string, track: string, who: string, qty: number): MailWords {
  const oven = { eyebrow: 'Din Panetti er på vei', headline: 'Snart er det pizzakveld', tilesTitle: 'Forbered den første kvelden', heroAlt: 'Panetti Pizzetta Pro' }
  if (variant === 'a') return { ...oven, intro: `Ordren din ${gone}. Det er ikke lenge til du kan bake din første restaurantpizza hjemme.` }
  if (variant === 'b') return { eyebrow: oven.eyebrow, headline: `Snart står ${who || 'kjøkkenmaskinen'} på kjøkkenbenken`, tilesTitle: 'Gjør deg klar til første bruk', heroAlt: who || 'Kjøkkenmaskin', intro: `Ordren din ${gone}. Det er ikke lenge til du kan elte, piske og bake på ordentlig hjemme.` }
  if (variant === 'c') return { eyebrow: oven.eyebrow, headline: 'Snart er kjøkkenet ditt komplett', tilesTitle: 'Kom i gang med begge', heroAlt: 'Pizzaovn og kjøkkenmaskin', intro: `Pizzaovnen og kjøkkenmaskinen din ${gone}. ${track}` }
  if (variant === 'd') return { eyebrow: oven.eyebrow, headline: 'Tilbehøret til ovnen er på vei', tilesTitle: 'Få mest ut av ovnen', heroAlt: 'Tilbehør til pizzaovnen', intro: `Tilbehøret ditt ${gone}. Snart har du alt du trenger for å ta pizzaen til neste nivå.` }
  if (variant === 'e') return { eyebrow: oven.eyebrow, headline: 'Tilbehøret til kjøkkenmaskinen er på vei', tilesTitle: 'Bruk tilbehøret riktig', heroAlt: 'Tilbehør til kjøkkenmaskinen', intro: `Tilbehøret ditt ${gone}. Snart kan du bruke kjøkkenmaskinen til enda mer.` }
  if (variant === 'f') return { eyebrow: oven.eyebrow, headline: `${who || 'Det du bestilte'} er på vei`, tilesTitle: 'Bruk det riktig', heroAlt: who || 'Panetti', intro: `${who || 'Det du bestilte'} ${gone}. ${track}` }
  if (variant === 'g') return { eyebrow: oven.eyebrow, headline: `${qty} stk. er på vei`, tilesTitle: 'Gjør deg klar', heroAlt: who || 'Panetti', intro: `Ordren din med ${qty} stk. ${who} ${gone}. ${track}` }
  if (variant === 'h') return { eyebrow: oven.eyebrow, headline: 'Tilbehøret ditt er på vei', tilesTitle: 'Kom i gang', heroAlt: 'Tilbehør fra Panetti', intro: `Tilbehøret til ovnen og kjøkkenmaskinen din ${gone}. ${track}` }
  return { eyebrow: 'Pakken din er på vei', headline: 'Bestillingen din er på vei', tilesTitle: null, heroAlt: 'Panetti', intro: `Ordren din ${gone}. ${track}` }
}

function swedish(variant: VariantId, ctx: VariantCtx, gone: string, track: string, who: string, qty: number): MailWords {
  const eyebrow = 'Din Panetti är på väg'
  const ovenAlt = 'Panetti Pizzetta Pro'
  if (variant === 'a') return { eyebrow, headline: 'Snart är det pizzakväll', tilesTitle: 'Förbered den första kvällen', heroAlt: ovenAlt, intro: `Din order ${gone}. Det dröjer inte länge innan du kan baka din första restaurangpizza hemma.` }
  if (variant === 'b') {
    const chef = ctx.mixer?.family === 'primochef' && (ctx.families?.length ?? 0) <= 1
    return { eyebrow, headline: `Snart står ${who || 'köksmaskinen'} på bänken`, tilesTitle: 'Gör dig redo för första användningen', heroAlt: who || 'Köksmaskin', intro: chef ? `Din order ${gone}. Snart kan du ånga, steka och koka i en och samma maskin.` : `Din order ${gone}. Snart kan du knåda, vispa och baka på riktigt hemma.` }
  }
  if (variant === 'c') return { eyebrow, headline: 'Snart är köket komplett', tilesTitle: 'Kom igång med båda', heroAlt: 'Pizzaugn och köksmaskin', intro: `Din pizzaugn och din köksmaskin ${gone}. ${track}` }
  if (variant === 'd') return { eyebrow, headline: 'Tillbehören till ugnen är på väg', tilesTitle: 'Få ut mer av ugnen', heroAlt: 'Tillbehör till pizzaugnen', intro: `Dina tillbehör ${gone}. Snart har du det du behöver för att ta pizzan ett steg till.` }
  if (variant === 'e') return { eyebrow, headline: 'Tillbehören till köksmaskinen är på väg', tilesTitle: 'Använd tillbehören rätt', heroAlt: 'Tillbehör till köksmaskinen', intro: `Dina tillbehör ${gone}. Snart kan köksmaskinen göra ännu mer.` }
  if (variant === 'f') return { eyebrow, headline: `${who || 'Det du beställde'} är på väg`, tilesTitle: 'Så använder du det', heroAlt: who || 'Panetti', intro: `${who || 'Det du beställde'} ${gone}. ${track}` }
  if (variant === 'g') return { eyebrow, headline: `${qty} stycken är på väg`, tilesTitle: 'Gör dig redo', heroAlt: who || 'Panetti', intro: `Din order med ${qty} st. ${who} ${gone}. ${track}` }
  if (variant === 'h') return { eyebrow, headline: 'Dina tillbehör är på väg', tilesTitle: 'Kom igång', heroAlt: 'Tillbehör från Panetti', intro: `Tillbehören till ugnen och köksmaskinen ${gone}. ${track}` }
  return { eyebrow: 'Ditt paket är på väg', headline: 'Din beställning är på väg', tilesTitle: null, heroAlt: 'Panetti', intro: `Din order ${gone}. ${track}` }
}

function danish(variant: VariantId, ctx: VariantCtx, gone: string, track: string, who: string, qty: number): MailWords {
  const eyebrow = 'Din Panetti er på vej'
  if (variant === 'a') return { eyebrow, headline: 'Snart er det pizzaaften', tilesTitle: 'Gør den første aften klar', heroAlt: 'Panetti Pizzetta Pro', intro: `Din ordre ${gone}. Der går ikke længe, før du kan bage din første restaurantpizza derhjemme.` }
  if (variant === 'b') {
    const chef = ctx.mixer?.family === 'primochef' && (ctx.families?.length ?? 0) <= 1
    return { eyebrow, headline: `Snart står ${who || 'køkkenmaskinen'} på bordet`, tilesTitle: 'Gør dig klar til første brug', heroAlt: who || 'Køkkenmaskine', intro: chef ? `Din ordre ${gone}. Snart kan du dampe, stege og koge i én og samme maskine.` : `Din ordre ${gone}. Snart kan du ælte, piske og bage rigtigt derhjemme.` }
  }
  if (variant === 'c') return { eyebrow, headline: 'Snart er køkkenet komplet', tilesTitle: 'Kom i gang med begge', heroAlt: 'Pizzaovn og køkkenmaskine', intro: `Din pizzaovn og din køkkenmaskine ${gone}. ${track}` }
  if (variant === 'd') return { eyebrow, headline: 'Tilbehøret til ovnen er på vej', tilesTitle: 'Få mere ud af ovnen', heroAlt: 'Tilbehør til pizzaovnen', intro: `Dit tilbehør ${gone}. Snart har du det, der skal til for at tage pizzaen et skridt videre.` }
  if (variant === 'e') return { eyebrow, headline: 'Tilbehøret til køkkenmaskinen er på vej', tilesTitle: 'Brug tilbehøret rigtigt', heroAlt: 'Tilbehør til køkkenmaskinen', intro: `Dit tilbehør ${gone}. Snart kan køkkenmaskinen endnu mere.` }
  if (variant === 'f') return { eyebrow, headline: `${who || 'Det du bestilte'} er på vej`, tilesTitle: 'Sådan bruger du det', heroAlt: who || 'Panetti', intro: `${who || 'Det du bestilte'} ${gone}. ${track}` }
  if (variant === 'g') return { eyebrow, headline: `${qty} styk er på vej`, tilesTitle: 'Gør dig klar', heroAlt: who || 'Panetti', intro: `Din ordre med ${qty} stk. ${who} ${gone}. ${track}` }
  if (variant === 'h') return { eyebrow, headline: 'Dit tilbehør er på vej', tilesTitle: 'Kom i gang', heroAlt: 'Tilbehør fra Panetti', intro: `Tilbehøret til ovnen og køkkenmaskinen ${gone}. ${track}` }
  return { eyebrow: 'Din pakke er på vej', headline: 'Din bestilling er på vej', tilesTitle: null, heroAlt: 'Panetti', intro: `Din ordre ${gone}. ${track}` }
}

function finnish(variant: VariantId, ctx: VariantCtx, gone: string, track: string, who: string, qty: number): MailWords {
  const eyebrow = 'Panettisi on matkalla'
  if (variant === 'a') return { eyebrow, headline: 'Pian on pizzahetki', tilesTitle: 'Valmistaudu ensimmäiseen iltaan', heroAlt: 'Panetti Pizzetta Pro', intro: `Tilauksesi ${gone}. Kohta paistat ensimmäisen ravintolapizzasi kotona.` }
  if (variant === 'b') {
    const chef = ctx.mixer?.family === 'primochef' && (ctx.families?.length ?? 0) <= 1
    return { eyebrow, headline: `Pian ${who || 'yleiskone'} on keittiötasolla`, tilesTitle: 'Valmistaudu ensimmäiseen käyttöön', heroAlt: who || 'Yleiskone', intro: chef ? `Tilauksesi ${gone}. Pian höyrytät, paistat ja keität samalla koneella.` : `Tilauksesi ${gone}. Pian vaivaat, vatkaat ja leivot kunnolla kotona.` }
  }
  if (variant === 'c') return { eyebrow, headline: 'Pian keittiösi on valmis', tilesTitle: 'Pääse alkuun molemmilla', heroAlt: 'Pizzauuni ja yleiskone', intro: `Pizzauunisi ja yleiskoneesi ${gone}. ${track}` }
  if (variant === 'd') return { eyebrow, headline: 'Uunin tarvikkeet ovat matkalla', tilesTitle: 'Ota uunista enemmän irti', heroAlt: 'Pizzauunin tarvikkeet', intro: `Tarvikkeesi ${gone}. Pian sinulla on kaikki, millä viet pizzan seuraavalle tasolle.` }
  if (variant === 'e') return { eyebrow, headline: 'Yleiskoneen tarvikkeet ovat matkalla', tilesTitle: 'Käytä tarvikkeita oikein', heroAlt: 'Yleiskoneen tarvikkeet', intro: `Tarvikkeesi ${gone}. Pian yleiskoneella saa tehtyä vielä enemmän.` }
  if (variant === 'f') return { eyebrow, headline: `${who || 'Tilauksesi'} on matkalla`, tilesTitle: 'Näin käytät sitä', heroAlt: who || 'Panetti', intro: `${who || 'Tilauksesi'} ${gone}. ${track}` }
  if (variant === 'g') return { eyebrow, headline: `${qty} kappaletta on matkalla`, tilesTitle: 'Valmistaudu', heroAlt: who || 'Panetti', intro: `Tilauksesi, jossa on ${qty} kpl ${who}, ${gone}. ${track}` }
  if (variant === 'h') return { eyebrow, headline: 'Tarvikkeesi ovat matkalla', tilesTitle: 'Pääse alkuun', heroAlt: 'Panettin tarvikkeita', intro: `Uunin ja yleiskoneen tarvikkeet ${gone}. ${track}` }
  return { eyebrow: 'Pakettisi on matkalla', headline: 'Tilauksesi on matkalla', tilesTitle: null, heroAlt: 'Panetti', intro: `Tilauksesi ${gone}. ${track}` }
}

function german(variant: VariantId, ctx: VariantCtx, gone: string, track: string, who: string, qty: number): MailWords {
  const eyebrow = 'Deine Panetti ist unterwegs'
  if (variant === 'a') return { eyebrow, headline: 'Bald ist Pizzaabend', tilesTitle: 'Mach den ersten Abend startklar', heroAlt: 'Panetti Pizzetta Pro', intro: `Deine Bestellung ${gone}. Es dauert nicht mehr lange, bis du zu Hause deine erste Restaurantpizza backst.` }
  if (variant === 'b') {
    const chef = ctx.mixer?.family === 'primochef' && (ctx.families?.length ?? 0) <= 1
    return { eyebrow, headline: `Bald steht ${who || 'die Küchenmaschine'} auf der Arbeitsplatte`, tilesTitle: 'Bereit für den ersten Einsatz', heroAlt: who || 'Küchenmaschine', intro: chef ? `Deine Bestellung ${gone}. Bald dünstest, brätst und kochst du in einem Gerät.` : `Deine Bestellung ${gone}. Bald knetest, schlägst und backst du richtig zu Hause.` }
  }
  if (variant === 'c') return { eyebrow, headline: 'Bald ist deine Küche komplett', tilesTitle: 'Leg mit beiden los', heroAlt: 'Pizzaofen und Küchenmaschine', intro: `Dein Pizzaofen und deine Küchenmaschine ${gone}. ${track}` }
  if (variant === 'd') return { eyebrow, headline: 'Das Zubehör für den Ofen ist unterwegs', tilesTitle: 'Hol mehr aus dem Ofen', heroAlt: 'Zubehör für den Pizzaofen', intro: `Dein Zubehör ${gone}. Bald hast du alles, um die Pizza auf die nächste Stufe zu bringen.` }
  if (variant === 'e') return { eyebrow, headline: 'Das Zubehör für die Küchenmaschine ist unterwegs', tilesTitle: 'So nutzt du das Zubehör', heroAlt: 'Zubehör für die Küchenmaschine', intro: `Dein Zubehör ${gone}. Bald kann die Küchenmaschine noch mehr.` }
  if (variant === 'f') return { eyebrow, headline: `${who || 'Deine Bestellung'} ist unterwegs`, tilesTitle: 'So verwendest du es', heroAlt: who || 'Panetti', intro: `${who || 'Deine Bestellung'} ${gone}. ${track}` }
  if (variant === 'g') return { eyebrow, headline: `${qty} Stück sind unterwegs`, tilesTitle: 'Mach dich bereit', heroAlt: who || 'Panetti', intro: `Deine Bestellung mit ${qty}× ${who} ${gone}. ${track}` }
  if (variant === 'h') return { eyebrow, headline: 'Dein Zubehör ist unterwegs', tilesTitle: 'Leg los', heroAlt: 'Zubehör von Panetti', intro: `Das Zubehör für Ofen und Küchenmaschine ${gone}. ${track}` }
  return { eyebrow: 'Dein Paket ist unterwegs', headline: 'Deine Bestellung ist unterwegs', tilesTitle: null, heroAlt: 'Panetti', intro: `Deine Bestellung ${gone}. ${track}` }
}

export function mazzettiWords(language: TrackingLanguage, carrier: string, n: number): MailWords {
  const track = follow(language, n)
  if (language === 'sv') return {
    eyebrow: 'Din Mazzetti är på väg', headline: 'Snart kan du luta dig tillbaka', heroAlt: 'Mazzetti Advanced Comfort massagestol',
    tilesTitle: 'Innan stolen kommer fram',
    intro: `Din massagestol ${sent(language, carrier, n)}. Frakten är gratis, och stolen har 5 års garanti. ${track}`,
  }
  if (language === 'da') return {
    eyebrow: 'Din Mazzetti er på vej', headline: 'Snart kan du læne dig tilbage', heroAlt: 'Mazzetti Advanced Comfort massagestol',
    tilesTitle: 'Før stolen kommer frem',
    intro: `Din massagestol ${sent(language, carrier, n)}. Fragt er gratis, og stolen har 5 års garanti. ${track}`,
  }
  if (language === 'fi') return {
    eyebrow: 'Mazzettisi on matkalla', headline: 'Pian voit nojata taaksepäin', heroAlt: 'Mazzetti Advanced Comfort -hierontatuoli',
    tilesTitle: 'Ennen kuin tuoli saapuu',
    intro: `Hierontatuolisi ${sent(language, carrier, n)}. Toimitus on ilmainen, ja tuolilla on 5 vuoden takuu. ${track}`,
  }
  if (language === 'de') return {
    eyebrow: 'Dein Mazzetti ist unterwegs', headline: 'Bald kannst du dich zurücklehnen', heroAlt: 'Mazzetti Advanced Comfort Massagesessel',
    tilesTitle: 'Bevor der Sessel ankommt',
    intro: `Dein Massagesessel ${sent(language, carrier, n)}. Der Versand ist kostenlos, und auf den Sessel gibt es 5 Jahre Garantie. ${track}`,
  }
  return {
    eyebrow: 'Din Mazzetti er på vei', headline: 'Snart kan du lene deg tilbake', heroAlt: 'Mazzetti Advanced Comfort massasjestol',
    tilesTitle: 'Før stolen kommer frem',
    intro: `Massasjestolen din ${sent('nb', carrier, n)}. Frakten er gratis, og stolen har 5 års garanti. ${follow('nb', n)}`,
  }
}

type TileText = { title: string; blurb: string; url: string; alt: string }

const oven = {
  sv: 'https://panetti.se/panetti-pizzetta-pro-elektrisk-pizzaugn/',
  da: 'https://panetti.dk/panetti-pizzetta-pro-elektrisk-pizzaovn/',
  fi: 'https://www.panetti.fi/panetti-pizzetta-pro-sahkoinen-pizzauuni/',
  de: 'https://www.panetti.de/panetti-pizzetta-pro-elektrischer-pizzaofen/',
}
const care = {
  sv: 'https://panetti.se/pizzaugn-skotselset/',
  da: oven.da,
  fi: 'https://www.panetti.fi/pizzauunin-yllapitosetti/',
  de: 'https://www.panetti.de/2025/01/17/so-reinigst-du-den-pizzastein-in-deinem-pizzaofen/',
}
const tips = {
  sv: oven.sv,
  da: oven.da,
  fi: oven.fi,
  de: 'https://www.panetti.de/2025/01/17/5-tipps-fur-das-kochen-mit-einem-elektrischen-pizzaofen/',
}
const dough = {
  sv: 'https://panetti.se/den-perfekta-pizzadegen/',
  da: 'https://panetti.dk/den-perfekte-pizzadej/',
  fi: 'https://www.panetti.fi/taydellinen-pizzataikina/',
  de: 'https://www.panetti.de/der-richtige-pizzateig/',
}
const start = {
  sv: 'https://panetti.se/kom-igang-med-pizzetta-pro/',
  da: 'https://panetti.dk/kom-i-gang-med-pizzetta-pro/',
  fi: 'https://www.panetti.fi/aloita-pizzetta-pron-kaytto/',
  de: 'https://www.panetti.de/so-startest-du-mit-dem-pizzetta-pro/',
}
const firstBake = {
  sv: 'https://panetti.se/tips-infor-forsta-graddningen/',
  da: 'https://panetti.dk/tips-foer-foerste-bagning/',
  fi: 'https://www.panetti.fi/vinkit-ensimmaiseen-paistoon/',
  de: 'https://www.panetti.de/tipps-fuer-das-erste-backen/',
}
const stone = {
  sv: 'https://panetti.se/pizzasten/',
  da: 'https://panetti.dk/pizzasten/',
  fi: 'https://www.panetti.fi/pizzakivi/',
  de: 'https://www.panetti.de/pizzastein/',
}
const mix = {
  sv: 'https://panetti.se/primomix-koksmaskin/',
  da: 'https://panetti.dk/primomix-kokkenmaskine/',
  fi: 'https://www.panetti.fi/panetti-primomix-yleiskone/',
  de: 'https://www.panetti.de/primomix-kuchenmaschine/',
}
const chef = {
  sv: 'https://panetti.se/primochef-matlagningsassistent/',
  da: 'https://panetti.dk/primochef-madlavningsassistent/',
  fi: 'https://www.panetti.fi/primochef-keittioassistentti/',
  de: 'https://www.panetti.de/primochef-smart-kuechenassistent/',
}
const blender = {
  sv: 'https://panetti.se/promix-blender/',
  da: 'https://panetti.dk/promix-blender/',
  fi: mix.fi,
  de: 'https://www.panetti.de/promix-mixer/',
}
const grinder = {
  sv: 'https://panetti.se/promix-kottkvarn/',
  da: 'https://panetti.dk/promix-koedmaskine/',
  fi: mix.fi,
  de: 'https://www.panetti.de/promix-fleischwolf/',
}
const shredder = {
  sv: 'https://panetti.se/promix-rivtillbehor/',
  da: 'https://panetti.dk/promix-salatsnitter/',
  fi: mix.fi,
  de: 'https://www.panetti.de/promix-salatschneider/',
}
const pasta = {
  sv: 'https://panetti.se/promix-pastavals/',
  da: 'https://panetti.dk/promix-pastamaskine/',
  fi: mix.fi,
  de: 'https://www.panetti.de/promix-pasta-maker/',
}

function tile(language: Exclude<TrackingLanguage, 'nb'>, title: string, blurb: string, url: string, alt: string): TileText {
  return { title, blurb, url, alt }
}

const PANETTI_TILES: Record<Exclude<TrackingLanguage, 'nb'>, Record<string, TileText>> = {
  sv: {
    guide_dough: tile('sv', 'Den perfekta pizzadegen', 'Ge degen tid, så blir botten luftig.', dough.sv, 'Pizza från Pizzetta Pro'),
    guide_start: tile('sv', 'Kom igång', 'Så sätter du på Pizzetta Pro.', start.sv, 'Pizzetta Pro på köksbänken'),
    guide_tips: tile('sv', 'Tips inför första gräddningen', 'Förvärm så stenen blir riktigt het.', firstBake.sv, 'Pizza som gräddas'),
    help_preheat: tile('sv', 'Måste jag förvärma?', 'Ja. Ge ugnen en stund innan första pizzan.', tips.sv, 'Pizzetta Pro framifrån'),
    help_stone: tile('sv', 'Rengör pizzastenen', 'Låt ugnen svalna helt först.', stone.sv, 'Pizzasten'),
    mix_knead: tile('sv', 'Så mycket deg klarar den', 'Håll dig inom maskinens kapacitet.', mix.sv, 'Degkrok till PrimoMix'),
    mix_dish: tile('sv', 'Disk och rengöring', 'Se vilka delar som tål diskmaskin.', mix.sv, 'Visp till PrimoMix'),
    mix_faq: tile('sv', 'Frågor om köksmaskinen', 'Svaren samlade på ett ställe.', mix.sv, 'PrimoMix köksmaskin'),
    chef_can: tile('sv', 'Vad kan PrimoChef?', 'Koka, steka och baka i samma maskin.', chef.sv, 'PrimoChef'),
    chef_prog: tile('sv', 'Automatiska program', 'Så väljer du rätt program.', chef.sv, 'PrimoChef med mat'),
    chef_box: tile('sv', 'Vad följer med?', 'Allt som ligger i kartongen.', chef.sv, 'PrimoChef med tillbehör'),
    promix_blender: tile('sv', 'ProMix Blender', 'Tillbehör till ProMix.', blender.sv, 'ProMix Blender'),
    promix_grinder: tile('sv', 'ProMix Köttkvarn', 'Tillbehör till ProMix.', grinder.sv, 'ProMix köttkvarn'),
    promix_shredder: tile('sv', 'ProMix Rivtillbehör', 'Tillbehör till ProMix.', shredder.sv, 'ProMix rivtillbehör'),
    promix_pasta: tile('sv', 'ProMix Pastavals', 'Tillbehör till ProMix.', pasta.sv, 'ProMix pastavals'),
  },
  da: {
    guide_dough: tile('da', 'Den perfekte pizzadej', 'Giv dejen tid, så bliver bunden luftig.', dough.da, 'Pizza fra Pizzetta Pro'),
    guide_start: tile('da', 'Kom i gang', 'Sådan tænder du Pizzetta Pro.', start.da, 'Pizzetta Pro på køkkenbordet'),
    guide_tips: tile('da', 'Tips før første bagning', 'Forvarm, så stenen bliver rigtig varm.', firstBake.da, 'Pizza der bages'),
    help_preheat: tile('da', 'Skal jeg forvarme?', 'Ja. Giv ovnen tid før den første pizza.', tips.da, 'Pizzetta Pro forfra'),
    help_stone: tile('da', 'Rengør pizzastenen', 'Lad ovnen køle helt af først.', stone.da, 'Pizzasten'),
    mix_knead: tile('da', 'Så meget dej kan den tage', 'Hold dig inden for maskinens kapacitet.', mix.da, 'Dejkrog til PrimoMix'),
    mix_dish: tile('da', 'Opvask og rengøring', 'Se hvilke dele der tåler opvaskemaskine.', mix.da, 'Piskeris til PrimoMix'),
    mix_faq: tile('da', 'Spørgsmål om køkkenmaskinen', 'Svarene samlet ét sted.', mix.da, 'PrimoMix køkkenmaskine'),
    chef_can: tile('da', 'Hvad kan PrimoChef?', 'Koge, stege og bage i samme maskine.', chef.da, 'PrimoChef'),
    chef_prog: tile('da', 'Automatiske programmer', 'Sådan vælger du det rigtige program.', chef.da, 'PrimoChef med mad'),
    chef_box: tile('da', 'Hvad følger med?', 'Alt det der ligger i kassen.', chef.da, 'PrimoChef med tilbehør'),
    promix_blender: tile('da', 'ProMix Blender', 'Tilbehør til ProMix.', blender.da, 'ProMix Blender'),
    promix_grinder: tile('da', 'ProMix Kødhakker', 'Tilbehør til ProMix.', grinder.da, 'ProMix kødhakker'),
    promix_shredder: tile('da', 'ProMix Rivejern', 'Tilbehør til ProMix.', shredder.da, 'ProMix rivejern'),
    promix_pasta: tile('da', 'ProMix Pastamaskine', 'Tilbehør til ProMix.', pasta.da, 'ProMix pastamaskine'),
  },
  fi: {
    guide_dough: tile('fi', 'Täydellinen pizzataikina', 'Anna taikinalle aikaa, niin pohjasta tulee kuohkea.', dough.fi, 'Pizza Pizzetta Prosta'),
    guide_start: tile('fi', 'Näin aloitat', 'Näin käynnistät Pizzetta Pron.', start.fi, 'Pizzetta Pro keittiötasolla'),
    guide_tips: tile('fi', 'Vinkit ensimmäiseen paistoon', 'Esilämmitä, jotta kivi on kunnolla kuuma.', firstBake.fi, 'Paistuva pizza'),
    help_preheat: tile('fi', 'Pitääkö uuni esilämmittää?', 'Kyllä. Anna uunille aikaa ennen ensimmäistä pizzaa.', tips.fi, 'Pizzetta Pro edestä'),
    help_stone: tile('fi', 'Pizzakiven puhdistus', 'Anna uunin jäähtyä kokonaan ensin.', stone.fi, 'Pizzakivi'),
    mix_knead: tile('fi', 'Näin paljon taikinaa mahtuu', 'Pysy koneen kapasiteetissa.', mix.fi, 'PrimoMixin taikinakoukku'),
    mix_dish: tile('fi', 'Pesu ja puhdistus', 'Katso, mitkä osat kestävät astianpesukoneen.', mix.fi, 'PrimoMixin vispilä'),
    mix_faq: tile('fi', 'Kysymyksiä yleiskoneesta', 'Vastaukset samassa paikassa.', mix.fi, 'PrimoMix-yleiskone'),
    chef_can: tile('fi', 'Mitä PrimoChef osaa?', 'Keitä, paista ja leivo samalla koneella.', chef.fi, 'PrimoChef'),
    chef_prog: tile('fi', 'Automaattiset ohjelmat', 'Näin valitset oikean ohjelman.', chef.fi, 'PrimoChef ja valmis ruoka'),
    chef_box: tile('fi', 'Mitä pakkauksessa on?', 'Kaikki osat, jotka tulevat mukana.', chef.fi, 'PrimoChef ja tarvikkeet'),
    promix_blender: tile('fi', 'ProMix-tehosekoitin', 'Lisäosa ProMixiin.', blender.fi, 'ProMix-tehosekoitin'),
    promix_grinder: tile('fi', 'ProMix-lihamylly', 'Lisäosa ProMixiin.', grinder.fi, 'ProMix-lihamylly'),
    promix_shredder: tile('fi', 'ProMix-raastin', 'Lisäosa ProMixiin.', shredder.fi, 'ProMix-raastin'),
    promix_pasta: tile('fi', 'ProMix-pastakone', 'Lisäosa ProMixiin.', pasta.fi, 'ProMix-pastakone'),
  },
  de: {
    guide_dough: tile('de', 'Der richtige Pizzateig', 'Gib dem Teig Zeit, dann wird der Boden luftig.', dough.de, 'Pizza aus dem Pizzetta Pro'),
    guide_start: tile('de', 'So startest du', 'So schaltest du den Pizzetta Pro ein.', start.de, 'Pizzetta Pro auf der Arbeitsplatte'),
    guide_tips: tile('de', 'Tipps für das erste Backen', 'Heiz vor, damit der Stein richtig heiß ist.', firstBake.de, 'Pizza im Ofen'),
    help_preheat: tile('de', 'Muss ich vorheizen?', 'Ja. Gib dem Ofen Zeit vor der ersten Pizza.', tips.de, 'Pizzetta Pro von vorn'),
    help_stone: tile('de', 'Pizzastein reinigen', 'Lass den Ofen zuerst ganz abkühlen.', care.de, 'Pizzastein'),
    mix_knead: tile('de', 'So viel Teig schafft sie', 'Bleib innerhalb der Kapazität.', mix.de, 'Knethaken für die PrimoMix'),
    mix_dish: tile('de', 'Spülen und reinigen', 'Welche Teile in die Spülmaschine dürfen.', mix.de, 'Schneebesen für die PrimoMix'),
    mix_faq: tile('de', 'Fragen zur Küchenmaschine', 'Die Antworten an einem Ort.', mix.de, 'PrimoMix Küchenmaschine'),
    chef_can: tile('de', 'Was kann der PrimoChef?', 'Kochen, braten und backen in einem Gerät.', chef.de, 'PrimoChef'),
    chef_prog: tile('de', 'Automatische Programme', 'So wählst du das passende Programm.', chef.de, 'PrimoChef mit Essen'),
    chef_box: tile('de', 'Was liegt im Karton?', 'Alle Teile, die mitgeliefert werden.', chef.de, 'PrimoChef mit Zubehör'),
    promix_blender: tile('de', 'ProMix Mixer', 'Zubehör für die ProMix.', blender.de, 'ProMix Mixer'),
    promix_grinder: tile('de', 'ProMix Fleischwolf', 'Zubehör für die ProMix.', grinder.de, 'ProMix Fleischwolf'),
    promix_shredder: tile('de', 'ProMix Schnitzelwerk', 'Zubehör für die ProMix.', shredder.de, 'ProMix Schnitzelwerk'),
    promix_pasta: tile('de', 'ProMix Pastamaschine', 'Zubehör für die ProMix.', pasta.de, 'ProMix Pastamaschine'),
  },
}

export function panettiTile(language: TrackingLanguage, key: string): TileText | undefined {
  if (language === 'nb') return undefined
  return PANETTI_TILES[language][key]
}

export type MazzettiTile = { file: string; title: string; blurb: string; url: string; alt: string }

export function mazzettiTiles(language: TrackingLanguage): MazzettiTile[] {
  const chair = 'mazzetti-hero-chair.jpg'
  const beige = 'mazzetti-tile-beige.jpg'
  const room = 'mazzetti-tile-room.jpg'
  if (language === 'sv') return [
    { file: chair, title: 'Advanced Comfort', blurb: 'Stolen som är på väg hem till dig.', url: 'https://www.mazzetti.se/mazzetti-advanced-comfort-massagestol-svart/', alt: 'Svart Mazzetti Advanced Comfort' },
    { file: beige, title: 'Välj rätt stol', blurb: 'En kort guide innan den står på plats.', url: 'https://www.mazzetti.se/massagestol-kopguide/', alt: 'Beige Mazzetti Advanced Comfort' },
    { file: room, title: 'Garanti och villkor', blurb: '5 års garanti och fri frakt.', url: 'https://www.mazzetti.se/villkor/', alt: 'Mazzetti-stol i ett rum' },
  ]
  if (language === 'da') return [
    { file: chair, title: 'Advanced Comfort', blurb: 'Stolen der er på vej hjem til dig.', url: 'https://www.mazzetti.dk/product/mazzetti-advanced-comfort-massasjestol-sort/', alt: 'Sort Mazzetti Advanced Comfort' },
    { file: beige, title: 'Find den rigtige plads', blurb: 'Stolen skal stå plant, med lidt luft omkring.', url: 'https://www.mazzetti.dk/product/mazzetti-advanced-comfort-massasjestol-beige/', alt: 'Beige Mazzetti Advanced Comfort' },
    { file: room, title: 'Garanti og vilkår', blurb: '5 års garanti og gratis fragt.', url: 'https://www.mazzetti.dk/vilkar-og-betingelser/', alt: 'Mazzetti-stol i et rum' },
  ]
  if (language === 'fi') return [
    { file: chair, title: 'Advanced Comfort', blurb: 'Tuoli, joka on matkalla kotiisi.', url: 'https://mazzetti.fi/mazzetti-hierontatuoli-testin-paras/', alt: 'Musta Mazzetti Advanced Comfort' },
    { file: beige, title: '5 vuoden takuu', blurb: 'Materiaali- ja valmistusvirheet kuuluvat takuuseen.', url: 'https://mazzetti.fi/garanti/', alt: 'Beige Mazzetti Advanced Comfort' },
    { file: room, title: 'Toimitus ja ehdot', blurb: 'Ilmainen toimitus kotiovelle.', url: 'https://mazzetti.fi/ehdot-ja-edellytykset/', alt: 'Mazzetti-tuoli huoneessa' },
  ]
  if (language === 'de') return [
    { file: chair, title: 'Advanced Comfort', blurb: 'Der Sessel, der zu dir unterwegs ist.', url: 'https://www.mazzetti.no/mazzetti-massasjestol-best-i-test/', alt: 'Schwarzer Mazzetti Advanced Comfort' },
    { file: beige, title: '5 Jahre Garantie', blurb: 'Material- und Herstellungsfehler sind abgedeckt.', url: 'https://www.mazzetti.no/vilkar-og-betingelser/', alt: 'Beiger Mazzetti Advanced Comfort' },
    { file: room, title: 'Kostenloser Versand', blurb: 'Der Sessel kommt zu dir nach Hause.', url: 'https://www.mazzetti.no/vilkar-og-betingelser/', alt: 'Mazzetti-Sessel im Raum' },
  ]
  return [
    { file: chair, title: 'Advanced Comfort', blurb: 'Stolen som er på vei hjem til deg.', url: 'https://www.mazzetti.no/mazzetti-massasjestol-best-i-test/', alt: 'Svart Mazzetti Advanced Comfort' },
    { file: room, title: 'Stell av stolen', blurb: 'Slik holder du den pen i årevis.', url: 'https://www.mazzetti.no/slik-rengjor-og-vedlikeholder-du-massasjestolen-din/', alt: 'Mazzetti-stol i et rom' },
    { file: beige, title: 'Garanti og vilkår', blurb: '5 års garanti og gratis frakt.', url: 'https://www.mazzetti.no/vilkar-og-betingelser/', alt: 'Beige Mazzetti Advanced Comfort' },
  ]
}
