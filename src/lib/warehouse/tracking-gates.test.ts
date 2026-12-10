import { expect, it } from 'vitest'
import { decideTrackingEmail, nextWindowOpen, trackingAllowList, withinSendWindow, zonedTime } from './tracking-gates'
import { carrierForShop } from './shop-carrier'

const noon = new Date('2026-06-15T10:00:00Z') // 12:00 in Oslo (CEST)
const shipment = (createdAt: Date, extra: { collectedAt?: Date; availableAt?: Date } = {}) => ({ createdAt, collectedAt: extra.collectedAt ?? null, availableAt: extra.availableAt ?? null })
const env = (over: { [key: string]: string | undefined } = {}) => ({
  TRACKING_EMAIL_SHOPS: 'panetti.no',
  TRACKING_EMAIL_GOLIVE_AT: '2026-06-01T00:00:00Z',
  TRACKING_EMAIL_KILL_SWITCH: 'off',
  TRACKING_EMAIL_DRY_RUN: 'off',
  TRACKING_EMAIL_GROUP_MINUTES: '20',
  ...over,
})

it('sends only an allow-listed shop after go-live, once the grouping wait is over', () => {
  const ready = [shipment(new Date('2026-06-15T09:00:00Z'))]
  expect(decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: ready, env: env() })).toEqual({ action: 'send' })
  expect(decideTrackingEmail({ shop: 'www.panetti.no', now: noon, shipments: ready, env: env() })).toEqual({ action: 'send' })
})

it('sends nothing when the allow-list is empty and skips every other shop', () => {
  const ready = [shipment(new Date('2026-06-15T09:00:00Z'))]
  expect(decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: ready, env: env({ TRACKING_EMAIL_SHOPS: '' }) }).action).toBe('skip')
  expect(decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: ready, env: env({ TRACKING_EMAIL_SHOPS: undefined }) }).action).toBe('skip')
  for (const shop of ['panetti.se', 'panetti.de', 'mazzetti.no', 'mazzetti.se', 'mazzetti.dk', 'mazzetti.fi']) {
    expect(decideTrackingEmail({ shop, now: noon, shipments: ready, env: env() }).action, shop).toBe('skip')
  }
  expect(trackingAllowList(env())).toEqual(new Set(['panetti.no']))
})

it('keeps DHL shops on DHL and out of the panetti.no allow-list', () => {
  for (const shop of ['panetti.de', 'mazzetti.no', 'mazzetti.se', 'mazzetti.dk', 'mazzetti.fi']) expect(carrierForShop(shop)).toBe('DHL')
  for (const shop of ['panetti.no', 'panetti.se', 'panetti.dk', 'panetti.fi']) expect(carrierForShop(shop)).toBe('BRING')
})

it('skips a parcel linked before go-live and refuses to run with no go-live time', () => {
  const early = [shipment(new Date('2026-05-01T09:00:00Z'))]
  expect(decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: early, env: env() })).toMatchObject({ action: 'skip', reason: 'Parcel was linked before go-live' })
  expect(decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: early, env: env({ TRACKING_EMAIL_GOLIVE_AT: '' }) }).action).toBe('skip')
})

it('holds every shop while the kill switch is on, without treating that as a send', () => {
  const ready = [shipment(new Date('2026-06-15T09:00:00Z'))]
  const decision = decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: ready, env: env({ TRACKING_EMAIL_KILL_SWITCH: 'on' }) })
  expect(decision.action).toBe('wait')
  if (decision.action === 'wait') expect(decision.reason).toMatch(/switched off/)
})

it('dry-run is a decision to log and not to claim', () => {
  const ready = [shipment(new Date('2026-06-15T09:00:00Z'))]
  expect(decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: ready, env: env({ TRACKING_EMAIL_DRY_RUN: 'on' }) })).toEqual({ action: 'dry-run' })
})

it('waits out the grouping window after the first parcel link', () => {
  const just = [shipment(new Date('2026-06-15T09:50:00Z'))]
  const decision = decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: just, env: env() })
  expect(decision).toMatchObject({ action: 'wait', reason: 'Waiting for sibling parcels' })
  if (decision.action === 'wait') expect(decision.until.toISOString()).toBe('2026-06-15T10:10:00.000Z')
  expect(decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: just, env: env({ TRACKING_EMAIL_GROUP_MINUTES: '0' }) })).toEqual({ action: 'send' })
})

it('holds a linked order outside 07:00-22:00 shop time', () => {
  const ready = [shipment(new Date('2026-06-14T12:00:00Z'))]
  const night = new Date('2026-06-15T21:30:00Z') // 23:30 in Oslo
  expect(withinSendWindow(night, 'Europe/Oslo')).toBe(false)
  expect(withinSendWindow(noon, 'Europe/Oslo')).toBe(true)
  const decision = decideTrackingEmail({ shop: 'panetti.no', now: night, shipments: ready, timeZone: 'Europe/Oslo', env: env() })
  expect(decision.action).toBe('wait')
  if (decision.action === 'wait') expect(decision.until.toISOString()).toBe(nextWindowOpen(night, 'Europe/Oslo').toISOString())
  expect(zonedTime(2026, 6, 16, 7, 0, 'Europe/Oslo').toISOString()).toBe('2026-06-16T05:00:00.000Z')
})

it('skips a parcel that was already delivered when first seen', () => {
  const delivered = [shipment(new Date('2026-06-15T09:00:00Z'), { collectedAt: noon })]
  expect(decideTrackingEmail({ shop: 'panetti.no', now: noon, shipments: delivered, env: env() })).toMatchObject({ action: 'skip' })
})
