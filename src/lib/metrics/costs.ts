import { utcDay } from '../dates'
import type { CostPoint } from './types'

export type EffectiveCost = { costPerItem: number; handlingCost: number }

export type LandedCost = EffectiveCost & { freightPerUnit: number; dutyPerUnit: number }

const ZERO: EffectiveCost = { costPerItem: 0, handlingCost: 0 }
const ZERO_LANDED: LandedCost = { ...ZERO, freightPerUnit: 0, dutyPerUnit: 0 }

function pointOn(history: CostPoint[], date: Date): CostPoint | null {
  const day = utcDay(date).getTime()

  let best: CostPoint | null = null
  for (const point of history) {
    const from = utcDay(point.effectiveFrom).getTime()
    if (from > day) continue
    if (!best || from > utcDay(best.effectiveFrom).getTime()) best = point
  }
  return best
}

/**
 * The cost that was true on `date`: the cost point with the latest
 * effectiveFrom that is on or before that day.
 *
 * If no cost was ever entered for that period the cost is ZERO - we never
 * guess. The UI flags zero-cost products so they get noticed, not hidden.
 *
 * Freight and duty are deliberately absent from this return. Profit has
 * always been costPerItem + handlingCost, and adding landed extras here
 * would rewrite every historical margin the day the columns shipped.
 */
export function costOn(history: CostPoint[], date: Date): EffectiveCost {
  const best = pointOn(history, date)
  if (!best) return ZERO
  return { costPerItem: best.costPerItem, handlingCost: best.handlingCost }
}

/**
 * The full landed cost on `date`: product cost, handling, inbound freight
 * and duty. Used by unit economics and inventory cash, never by the profit
 * engine.
 */
export function landedOn(history: CostPoint[], date: Date): LandedCost {
  const best = pointOn(history, date)
  if (!best) return ZERO_LANDED
  return {
    costPerItem: best.costPerItem,
    handlingCost: best.handlingCost,
    freightPerUnit: best.freightPerUnit ?? 0,
    dutyPerUnit: best.dutyPerUnit ?? 0,
  }
}

/** Landed COGS of one unit, in the same minor units as the cost row. */
export function landedCogsOf(cost: LandedCost): number {
  return cost.costPerItem + cost.handlingCost + cost.freightPerUnit + cost.dutyPerUnit
}
