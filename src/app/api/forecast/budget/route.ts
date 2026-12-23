import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth/current-user'
import { assertOperations, AuthError } from '@/lib/auth/guard'
import { loadBudget } from '@/lib/forecast/load'

const NO_STORE = { 'Cache-Control': 'private, no-store' }
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE })

export const dynamic = 'force-dynamic'

/** Monthly totals of the uploaded sales plan, defaulting to 2027. */
export async function GET(req: Request) {
  try {
    assertOperations(await currentUser())
    const asked = Number(new URL(req.url).searchParams.get('year'))
    const year = Number.isInteger(asked) && asked > 0 ? asked : 2027
    const view = await loadBudget(year)
    return NextResponse.json(view, { headers: NO_STORE })
  } catch (e) {
    if (e instanceof AuthError) return fail(e.message, 403)
    console.error(e)
    return fail('Could not load the sales budget', 500)
  }
}
