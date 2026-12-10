/**
 * Env-var gates for the automatic tracking email. No new columns: production
 * deploys run `prisma db push`, so a schema change would ship with the code.
 *
 * Empty TRACKING_EMAIL_SHOPS sends nothing. A shop not on the list, including
 * every DHL shop, is skipped. Orders whose first parcel was linked at or
 * before TRACKING_EMAIL_GOLIVE_AT are skipped. The kill switch and the dry
 * run never claim the order.
 */

export type GateShipment = { createdAt: Date | null; collectedAt: Date | null; availableAt: Date | null }

export type GateDecision =
  | { action: 'send' }
  | { action: 'dry-run' }
  | { action: 'wait'; until: Date; reason: string }
  | { action: 'skip'; reason: string }

const WINDOW_OPEN = 7
const WINDOW_CLOSE = 22

function flag(value: string | undefined) {
  return /^(1|on|true|yes)$/i.test(value?.trim() ?? '')
}

type Env = { [key: string]: string | undefined }

export function trackingAllowList(env: Env = process.env): Set<string> {
  return new Set((env.TRACKING_EMAIL_SHOPS ?? '').split(',').map(s => s.trim().toLowerCase().replace(/^www\./, '')).filter(Boolean))
}

export function groupMinutes(env: Env = process.env) {
  const raw = env.TRACKING_EMAIL_GROUP_MINUTES
  if (raw == null || raw.trim() === '') return 20
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? n : 20
}

function goLiveAt(env: Env): Date | null {
  const raw = env.TRACKING_EMAIL_GOLIVE_AT?.trim()
  if (!raw) return null
  const t = Date.parse(raw)
  return Number.isNaN(t) ? null : new Date(t)
}

function zonedParts(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(now)
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value)
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') }
}

/** UTC instant of a wall-clock time in `timeZone`. One offset correction is enough away from a DST fold. */
export function zonedTime(year: number, month: number, day: number, hour: number, minute: number, timeZone: string) {
  let utc = Date.UTC(year, month - 1, day, hour, minute)
  for (let i = 0; i < 2; i++) {
    const got = zonedParts(new Date(utc), timeZone)
    const delta = Date.UTC(year, month - 1, day, hour, minute) - Date.UTC(got.year, got.month - 1, got.day, got.hour, got.minute)
    if (delta === 0) break
    utc += delta
  }
  return new Date(utc)
}

export function withinSendWindow(now: Date, timeZone: string) {
  const { hour } = zonedParts(now, timeZone)
  return hour >= WINDOW_OPEN && hour < WINDOW_CLOSE
}

export function nextWindowOpen(now: Date, timeZone: string) {
  const parts = zonedParts(now, timeZone)
  const day = parts.hour >= WINDOW_CLOSE ? new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1)) : new Date(Date.UTC(parts.year, parts.month - 1, parts.day))
  return zonedTime(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), WINDOW_OPEN, 0, timeZone)
}

export function firstParcelLink(shipments: GateShipment[]): Date | null {
  const times = shipments.map(s => s.createdAt).filter((d): d is Date => d instanceof Date)
  if (!times.length) return null
  return times.reduce((min, d) => d < min ? d : min)
}

export function decideTrackingEmail(input: {
  shop: string
  now: Date
  shipments: GateShipment[]
  timeZone?: string | null
  env?: Env
}): GateDecision {
  const env = input.env ?? process.env
  const shop = input.shop.trim().toLowerCase().replace(/^www\./, '')
  if (flag(env.TRACKING_EMAIL_KILL_SWITCH))
    return { action: 'wait', until: new Date(input.now.getTime() + 30 * 60_000), reason: 'Tracking emails are switched off' }
  const allowed = trackingAllowList(env)
  if (!allowed.has(shop))
    return { action: 'skip', reason: allowed.size ? 'Shop is not allow-listed' : 'Tracking email allow-list is empty' }
  const golive = goLiveAt(env)
  if (!golive) return { action: 'skip', reason: 'Go-live time is not set' }
  const first = firstParcelLink(input.shipments) ?? input.now
  if (first.getTime() <= golive.getTime()) return { action: 'skip', reason: 'Parcel was linked before go-live' }
  if (input.shipments.length && input.shipments.every(s => s.collectedAt || s.availableAt))
    return { action: 'skip', reason: 'Parcel already delivered' }
  if (input.shipments.length) {
    const waitUntil = new Date(first.getTime() + groupMinutes(env) * 60_000)
    if (input.now < waitUntil) return { action: 'wait', until: waitUntil, reason: 'Waiting for sibling parcels' }
    const zone = input.timeZone?.trim() || 'Europe/Oslo'
    if (!withinSendWindow(input.now, zone))
      return { action: 'wait', until: nextWindowOpen(input.now, zone), reason: 'Outside the 07:00-22:00 send window' }
  }
  if (flag(env.TRACKING_EMAIL_DRY_RUN)) return { action: 'dry-run' }
  return { action: 'send' }
}
