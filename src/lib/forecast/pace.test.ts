import { describe, expect, it } from 'vitest'
import {
  allocateByMix,
  brandOf,
  daysElapsed,
  daysInMonth,
  expectedMtd,
  forecastPaceOnDay,
  matchesBrand,
  monthKind,
  projectedMonthEnd,
  variance,
} from './pace'

const day = (iso: string) => new Date(`${iso}T00:00:00Z`)

describe('daysInMonth', () => {
  it('knows February in a leap year and a 31-day month', () => {
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(daysInMonth(2028, 2)).toBe(29)
    expect(daysInMonth(2026, 12)).toBe(31)
  })
})

describe('monthKind and daysElapsed', () => {
  const today = day('2026-12-22')

  it('treats a finished month as fully elapsed', () => {
    expect(monthKind(2026, 11, today)).toBe('past')
    expect(daysElapsed(2026, 11, today)).toBe(30)
  })

  it('uses the current day of the month while the month is open', () => {
    expect(monthKind(2026, 12, today)).toBe('current')
    expect(daysElapsed(2026, 12, today)).toBe(22)
  })

  it('has nothing elapsed in a month that has not started', () => {
    expect(monthKind(2027, 1, today)).toBe('future')
    expect(daysElapsed(2027, 1, today)).toBe(0)
  })
})

describe('expectedMtd', () => {
  it('is the linear daily share of the month forecast', () => {
    expect(expectedMtd(310, 10, 31)).toBeCloseTo(100)
  })

  it('is the whole forecast once the month is over, and zero before it starts', () => {
    expect(expectedMtd(310, 31, 31)).toBe(310)
    expect(expectedMtd(310, 0, 31)).toBe(0)
  })
})

describe('projectedMonthEnd', () => {
  it('runs the current rate out to the last day', () => {
    expect(projectedMonthEnd(110, 10, 31, 'current')).toBeCloseTo(341)
  })

  it('is the actual once the month is over, and zero before it starts', () => {
    expect(projectedMonthEnd(280, 30, 30, 'past')).toBe(280)
    expect(projectedMonthEnd(0, 0, 31, 'future')).toBe(0)
  })
})

describe('variance', () => {
  it('signs the gap and the percent against expected', () => {
    expect(variance(120, 100)).toEqual({ delta: 20, pct: 20 })
    expect(variance(80, 100)).toEqual({ delta: -20, pct: -20 })
  })

  it('leaves the percent blank when there was nothing to expect', () => {
    expect(variance(5, 0)).toEqual({ delta: 5, pct: null })
    expect(variance(0, 0)).toEqual({ delta: 0, pct: 0 })
  })
})

describe('brandOf', () => {
  it('reads the brand from the name the sheet and the shops already use', () => {
    expect(brandOf('Panetti Pizzetta Primo')).toBe('Panetti')
    expect(brandOf('Mazzetti.no')).toBe('Mazzetti')
    expect(brandOf('Massasjepistol Pro X')).toBeNull()
  })

  it('lets All through and otherwise keeps only that brand', () => {
    expect(matchesBrand('Panetti Brush', 'All')).toBe(true)
    expect(matchesBrand('Panetti Brush', 'Panetti')).toBe(true)
    expect(matchesBrand('Panetti Brush', 'Mazzetti')).toBe(false)
  })
})

describe('allocateByMix', () => {
  it('splits units by weight and keeps the parts summing to the total', () => {
    const split = allocateByMix(10, new Map([['NO', 2], ['SE', 1], ['DK', 1]]))
    expect([...split.values()].reduce((a, b) => a + b, 0)).toBe(10)
    expect(split.get('NO')).toBe(5)
  })

  it('returns zeros when there is no mix to split by', () => {
    expect(allocateByMix(10, new Map([['NO', 0]])).get('NO')).toBe(0)
  })
})

describe('forecastPaceOnDay', () => {
  it('is a straight line from day 1 to the last day of the month', () => {
    expect(forecastPaceOnDay(310, 1, 31)).toBeCloseTo(10)
    expect(forecastPaceOnDay(310, 31, 31)).toBe(310)
  })
})
