import { timingSafeEqual } from 'node:crypto'
import { readTrackingDelivery, TrackingInputError } from '@/lib/warehouse/tracking-mail'
import { sendTracking, TrackingDeliveryError } from '@/lib/warehouse/send-tracking'

const LIMIT = 512 * 1024

/** One incoming S3PL customer-order delivery. S3PL or its relay posts raw XML. */
export async function POST(req: Request) {
  const secret = process.env.S3PL_TRACKING_SECRET
  if (!secret) return Response.json({ error: 'S3PL tracking feed is not configured' }, { status: 503 })
  const supplied = Buffer.from(req.headers.get('authorization') ?? '')
  const expected = Buffer.from('Bearer ' + secret)
  if (expected.length !== supplied.length || !timingSafeEqual(supplied, expected))
    return Response.json({ error: 'Unauthorised' }, { status: 401 })
  try {
    const reader = req.body?.getReader()
    if (!reader) throw new TrackingInputError('Expected XML')
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.length
      if (size > LIMIT) {
        await reader.cancel()
        return Response.json({ error: 'Delivery XML exceeds 512 KiB' }, { status: 413 })
      }
      chunks.push(value)
    }
    const delivery = readTrackingDelivery(Buffer.concat(chunks).toString('utf8'))
    return Response.json(await sendTracking(delivery))
  } catch (error) {
    if (error instanceof TrackingInputError) return Response.json({ error: error.message }, { status: 422 })
    if (error instanceof TrackingDeliveryError) return Response.json({ error: error.message }, { status: error.status })
    console.error('S3PL tracking email failed', error)
    return Response.json({ error: 'Could not process the tracking notification' }, { status: 500 })
  }
}
