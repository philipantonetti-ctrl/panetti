import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth/current-user'
import { assertOperations, AuthError } from '@/lib/auth/guard'
import { loadPace } from '@/lib/forecast/load'
import { FORECAST_YEARS, isBrandFilter, isCountryFilter } from '@/lib/forecast/pace'
import { getSetting } from '@/lib/settings'
import { todayInZone } from '@/lib/tz'

const NO_STORE = { 'Cache-Control': 'private, no-store' }
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE })

export const dynamic = 'force-dynamic'

/**
 * Daily sales pace against the uploaded sales plan.
 *
 * Same operations gate as Inventory: the operations manager already uploads
 * the plan and reads the orders this page compares.
 */
export async function GET(req: Request) {
  try {
    assertOperations(await currentUser())
    const params = new URL(req.url).searchParams
    const setting = await getSetting()
    const today = todayInZone(setting.timezone)

    const yearAsked = Number(params.get('year'))
    const monthAsked = Number(params.get('month'))
    const year = Number.isInteger(yearAsked) && yearAsked > 0 ? yearAsked : today.getUTCFullYear()
    const month = Number.isInteger(monthAsked) && monthAsked >= 1 && monthAsked <= 12 ? monthAsked : today.getUTCMonth() + 1
    if (!(FORECAST_YEARS as readonly number[]).includes(year) && year !== today.getUTCFullYear()) {
      return fail('Choose a year from 2026 or 2027.', 400)
    }

    const brandRaw = params.get('brand') ?? 'All'
    const countryRaw = params.get('country') ?? 'All'
    if (!isBrandFilter(brandRaw)) return fail('Brand must be All, Panetti or Mazzetti.', 400)
    if (!isCountryFilter(countryRaw)) return fail('Country must be All, NO, SE, DK, FI or DE.', 400)

    const view = await loadPace({ year, month, brand: brandRaw, country: countryRaw })
    return NextResponse.json(view, { headers: NO_STORE })
  } catch (e) {
    if (e instanceof AuthError) return fail(e.message, 403)
    console.error(e)
    return fail('Could not load the sales pace', 500)
  }
}
