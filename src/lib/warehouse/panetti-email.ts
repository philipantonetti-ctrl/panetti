import { appUrl } from '../auth/reset-link'

export type TrackingOrderDetails = {
  items: { name: string; quantity: number; image?: string | null; amount?: number }[]
  currency: string
  total: number
  date: Date
  address?: string[]
  stage: 'ready' | 'shipped' | 'delivered'
}

export function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

export function panettiAsset(name: string) {
  return appUrl() + '/email/panetti/' + name
}

const table = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"'
const serif = "Georgia,'Times New Roman',serif"
const eyebrow = 'font:bold 11px/1.5 Arial,sans-serif;text-transform:uppercase;letter-spacing:2px;color:#936616'
const orange = '#ee4500'
const esc = escapeHtml

function photo(name: string, alt: string, width: number) {
  return `<img src="${esc(panettiAsset(name))}" width="${width}" alt="${esc(alt)}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0">`
}

function progress(stage: TrackingOrderDetails['stage'], english: boolean) {
  const labels = english ? ['Ordered', 'Tracking ready', 'Shipped', 'Delivered'] : ['Bestilt', 'Sporing klar', 'Sendt', 'Levert']
  const current = { ready: 1, shipped: 2, delivered: 3 }[stage]
  return `<table ${table}><tr>${labels.map((label, i) => {
    const color = i === current ? orange : i < current ? '#b78326' : '#918777'
    return `<td width="25%" align="center" valign="top" style="border-top:2px solid ${color};padding-top:5px;color:${color};font:bold 10px/1.4 Arial,sans-serif;text-transform:uppercase">${i <= current ? '&#9679;' : '&#9675;'}<br>${label}</td>`
  }).join('')}</tr></table>`
}

function summary(d: TrackingOrderDetails, number: string, english: boolean) {
  const locale = english ? 'en-GB' : 'nb-NO'
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: d.currency, maximumFractionDigits: 2, minimumFractionDigits: 0 })
  const rows = d.items.map(i => {
    const picture = i.image && /^https:\/\//i.test(i.image) ? `<img src="${esc(i.image)}" width="50" alt="" style="display:block;width:50px;height:auto;border:0">` : ''
    return `<tr><td width="58" style="border-bottom:1px solid #e2dbce;padding:9px 0">${picture}</td>
<td style="border-bottom:1px solid #e2dbce;padding:9px 4px;overflow-wrap:anywhere"><strong>${esc(i.name)}</strong><br><span style="color:#67645d;font-size:13px">${english ? 'Quantity' : 'Antall'}: ${i.quantity}</span></td>
<td align="right" style="border-bottom:1px solid #e2dbce;white-space:nowrap">${i.amount === undefined ? '' : esc(money.format(i.amount / 100))}</td></tr>`
  }).join('')
  const date = d.date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Oslo' })
  return `<p style="${eyebrow}">${english ? 'Your order' : 'Din ordre'}</p><p style="font-size:13px;color:#625f59">#${esc(number)} &middot; ${esc(date)}</p>
<table ${table} style="font:14px/1.5 Arial,sans-serif">${rows}<tr><td colspan="2" style="padding:12px 0"><b>${english ? 'Total' : 'Totalt'}</b></td><td align="right"><b>${esc(money.format(d.total / 100))}</b></td></tr></table>
${d.address?.length ? `<p style="${eyebrow};margin-bottom:4px">${english ? 'Shipping address' : 'Leveringsadresse'}</p><p style="margin:0">${d.address.map(esc).join('<br>')}</p>` : ''}`
}

function tips(english: boolean) {
  const cards = english ? [
    ['dough.jpg', 'Prepare the dough', 'Give your dough time to rise.'],
    ['start.jpg', 'Get started', 'Check the setup guide for your oven.'],
    ['baking.jpg', 'Your first bake', 'Preheat the stone before baking.'],
  ] : [
    ['dough.jpg', 'Den perfekte pizzadeigen', 'Gi deigen god tid til å heve.'],
    ['start.jpg', 'Kom i gang', 'Se hvordan du setter opp pizzaovnen.'],
    ['baking.jpg', 'Tips før første steking', 'Forvarm steinen før du steker pizzaen.'],
  ]
  return `<div style="text-align:center;margin-top:34px"><span style="${eyebrow}">${english ? 'While you wait' : 'Mens du venter'}</span>
<h2 style="font:24px/1.2 ${serif};margin:8px 0 20px">${english ? 'Get ready for pizza night' : 'Forbered den første kvelden'}</h2></div>
<table ${table}><tr>${cards.map(([file, title, tip]) => `<td width="33%" valign="top" style="padding:0 3px;font:13px/1.45 Arial,sans-serif">${photo(file, '', 158)}<p style="margin:7px 0 2px"><b>${title}</b></p><span style="color:#67645d">${tip}</span></td>`).join('')}</tr></table>`
}

export function renderPanettiEmail(input: {
  english: boolean; number: string; reference: string; carrier: string; url: string; hello: string; intro: string; button: string;
  details?: TrackingOrderDetails; support?: string
}) {
  const { english, details, carrier } = input
  const oven = details?.items.some(i => /^(?:panetti\s+)?pizzetta\s+(?:pro|primo)(?:$|\s*[-–—]|\s+(?:pizzaovn|pizzaofen|pizzauuni|pizzaugn|pizza oven|elektrisk|electric|elektrischer)\b)/i.test(i.name.trim()))
  const stage = details?.stage ?? 'ready'
  const title = oven ? (english ? 'Pizza night is almost here' : 'Snart er det pizzakveld') : (english ? 'Track your order' : 'Spor bestillingen din')
  const logo = photo('wordmark.png', 'Panetti', 178)
  const contact = input.support && /^[^\s<>"@]+@[^\s<>"@]+\.[a-z]{2,}$/i.test(input.support) ? input.support : null
  return `<!doctype html><html lang="${english ? 'en' : 'nb'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head><body style="margin:0;background:#e9e3d8;color:#191919;font:16px/1.55 Arial,sans-serif">
<table ${table} bgcolor="#e9e3d8"><tr><td align="center" style="padding:20px 8px">
<!--[if mso]><table role="presentation" width="600"><tr><td><![endif]-->
<table ${table} bgcolor="#f6f1e8" style="max-width:600px;margin:auto;background:#f6f1e8;font:16px/1.55 Arial,sans-serif;color:#191919">
<tr><td align="center" bgcolor="#000000" style="padding:21px 0;border-bottom:2px solid #d9a544">${logo}</td></tr>
${oven ? `<tr><td>${photo('oven.jpg', english ? 'Panetti pizza oven' : 'Panetti pizzaovn', 600)}</td></tr>` : ''}
<tr><td style="padding:34px 7% 22px"><div style="text-align:center"><span style="${eyebrow}">${stage === 'shipped' ? (english ? 'Your Panetti is on its way' : 'Din Panetti er på vei') : (english ? 'Your Panetti order' : 'Din Panetti-bestilling')}</span>
<h1 style="font:36px/1.15 ${serif};margin:14px 0 24px">${esc(title)}</h1><p>${esc(input.hello)}</p><p style="margin-bottom:32px">${esc(input.intro)}</p></div>
${progress(stage, english)}
<table ${table} bgcolor="#ffffff" style="margin:24px 0;border:1px solid #e1d8c8;border-radius:8px"><tr><td align="center" style="padding:23px 6%">
<div style="${eyebrow};color:#686868">${english ? 'Tracking reference' : 'Sporingsreferanse'}</div>
<strong style="font-size:22px;overflow-wrap:anywhere">${esc(input.reference)}</strong><div style="font-size:14px">${english ? 'Carrier' : 'Transportør'}: <b>${carrier}</b></div>
<table ${table} style="margin-top:18px"><tr><td align="center" bgcolor="#ee4500" style="border-radius:28px;mso-padding-alt:13px 20px"><a href="${esc(input.url)}" style="display:block;padding:13px;color:white;text-decoration:none;font:bold 17px Arial,sans-serif">${input.button}</a></td></tr></table></td></tr></table>
${details ? summary(details, input.number, english) : ''}
${oven ? tips(english) : ''}
<p style="margin:28px 0 0;text-align:center;font-size:13px;color:#595750">${english ? 'Questions? Reply to this email' : 'Spørsmål? Svar på denne e-posten'}${contact ? ` ${english ? 'or contact' : 'eller kontakt oss på'} <a style="color:#b43d05" href="mailto:${esc(contact)}">${esc(contact)}</a>` : ''}.</p></td></tr>
<tr><td align="center" bgcolor="#141414" style="padding:12px;color:#d9ad5a;font:17px ${serif}">Panetti &middot; ${english ? 'Italian design' : 'Italiensk design'}</td></tr>
<tr><td align="center" bgcolor="#000000" style="padding:20px">${photo('wordmark.png', 'Panetti', 100)}</td></tr></table>
<!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`
}
