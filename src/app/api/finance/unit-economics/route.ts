import { NextResponse } from 'next/server'
import { z } from 'zod'
import { currentUser } from '@/lib/auth/current-user'
import { assertAdmin, AuthError } from '@/lib/auth/guard'
import { loadUnitEconomics } from '@/lib/data/load-unit-economics'
import { saveUnitEconomicsSettings } from '@/lib/unit-economics/config'

const NO_STORE = { 'Cache-Control': 'private, no-store' }

export const dynamic = 'force-dynamic'

/**
 * Owner-only unit economics. Marketing and operations never see cost, margin
 * or cash tied up - the same gate Dashboard profit already uses.
 */
export async function GET(req: Request) {
  try {
    assertAdmin(await currentUser())
    const params = new URL(req.url).searchParams
    const payload = await loadUnitEconomics({
      period: params.get('period'),
      preset: params.get('preset'),
      from: params.get('from'),
      to: params.get('to'),
      country: params.get('country'),
      shop: params.get('shop'),
      shopId: params.get('shopId'),
    })
    return NextResponse.json(payload, { headers: NO_STORE })
  } catch (e) {
    if (e instanceof AuthError)
      return NextResponse.json({ error: e.message }, { status: 403, headers: NO_STORE })
    console.error(e)
    return NextResponse.json({ error: 'Could not load unit economics' }, { status: 500, headers: NO_STORE })
  }
}

const Body = z.object({
  targetContributionMargin: z.number().min(0).max(0.95).optional(),
  refundRateAssumption: z.number().min(0).max(0.95).optional(),
  vatRates: z.record(z.string(), z.number().min(0).max(99)).optional(),
})

export async function PUT(req: Request) {
  try {
    assertAdmin(await currentUser())
    const parsed = Body.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'Check the formula settings' }, { status: 400, headers: NO_STORE })
    }
    const settings = await saveUnitEconomicsSettings(parsed.data)
    return NextResponse.json({ settings }, { headers: NO_STORE })
  } catch (e) {
    if (e instanceof AuthError)
      return NextResponse.json({ error: e.message }, { status: 403, headers: NO_STORE })
    console.error(e)
    return NextResponse.json({ error: 'Could not save formula settings' }, { status: 500, headers: NO_STORE })
  }
}
