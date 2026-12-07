import { z } from 'zod'
import { currentUser } from '@/lib/auth/current-user'
import { assertOperations, AuthError } from '@/lib/auth/guard'
import { sendTracking, TrackingDeliveryError } from '@/lib/warehouse/send-tracking'
import { carrierForShop } from '@/lib/warehouse/shop-carrier'

const body = z.object({
  shop: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/).transform(s => s.replace(/^www\./, '')),
  orderNumber: z.string().trim().regex(/^[\w.-]{1,100}$/),
  reference: z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{0,99}$/i),
  carrier: z.enum(['BRING', 'DHL']).optional(),
  action: z.enum(['preview', 'send']),
  recipient: z.string().max(320).optional(),
})

export async function POST(req: Request) {
  try {
    assertOperations(await currentUser())
    const data = body.safeParse(await req.json().catch(() => null))
    if (!data.success) return Response.json({ error: 'Check the webshop domain, order number and S3PL reference.' }, { status: 400 })
    const { action, recipient, ...delivery } = data.data
    const carrier = carrierForShop(delivery.shop) ?? delivery.carrier
    if (!carrier) return Response.json({ error: 'Select a carrier for this webshop.' }, { status: 400 })
    if (action === 'send' && !recipient) return Response.json({ error: 'Preview the recipient first.' }, { status: 400 })
    return Response.json(await sendTracking({ ...delivery, carrier }, action === 'preview', recipient), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    if (error instanceof AuthError) return Response.json({ error: error.message }, { status: 403 })
    if (error instanceof TrackingDeliveryError) return Response.json({ error: error.message }, { status: error.status })
    console.error('Tracking email request failed', error)
    return Response.json({ error: 'Could not process this tracking email.' }, { status: 500 })
  }
}
