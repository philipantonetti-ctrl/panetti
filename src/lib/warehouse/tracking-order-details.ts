import { z } from 'zod'
import { toMinor } from '../money'
import { decryptSecret } from '../secrets'
import { fetchOrderRaw } from '../woo/client'
import type { TrackingOrderDetails } from './panetti-email'

const address = z.object({
  first_name: z.string().optional(), last_name: z.string().optional(),
  address_1: z.string(), address_2: z.string().optional(), postcode: z.string().optional(), city: z.string().optional(), country: z.string().optional(),
})
const price = z.string().regex(/^\d+(?:\.\d+)?$/)
const liveOrder = z.object({
  id: z.number(), number: z.string(), currency: z.string(), total: price, billing: z.object({ email: z.string() }),
  shipping: address.optional(), line_items: z.array(z.object({
    name: z.string(), quantity: z.number(), total: price, total_tax: price,
    image: z.object({ src: z.string().nullish() }).nullish(),
  })),
})

type Shop = { wooUrl: string | null; wooKey: string | null; wooSecret: string | null }
type Order = { externalId: string; number: string; customerEmail: string | null; placedAt: Date; total: number; currency: string;
  items: { name: string; quantity: number; product: { imageUrl: string | null } }[]
  shipments: { handedInAt: Date | null; collectedAt: Date | null }[] }

export async function trackingOrderDetails(order: Order, shop: Shop): Promise<TrackingOrderDetails> {
  const parcels = order.shipments
  const stage = parcels.length && parcels.every(p => p.collectedAt) ? 'delivered'
    : parcels.length && parcels.every(p => p.handedInAt || p.collectedAt) ? 'shipped' : 'ready'
  const details: TrackingOrderDetails = {
    currency: order.currency, total: order.total, date: order.placedAt, stage,
    items: order.items.map(i => ({ name: i.name, quantity: i.quantity, image: i.product.imageUrl })),
  }
  if (!shop.wooUrl || !shop.wooKey || !shop.wooSecret) return details
  // Addresses live only in Woo. Read them for this rendering and keep the
  // tracking link available when the webshop is slow or unavailable.
  try {
    const raw = await fetchOrderRaw({ url: shop.wooUrl, key: decryptSecret(shop.wooKey), secret: decryptSecret(shop.wooSecret) }, order.externalId, 3500)
    const parsed = liveOrder.safeParse(raw)
    if (!parsed.success) return details
    const live = parsed.data
    if (String(live.id) !== order.externalId || live.number !== order.number || live.currency !== order.currency ||
      live.billing.email.trim().toLowerCase() !== order.customerEmail?.trim().toLowerCase()) return details
    const a = live.shipping
    if (a?.address_1.trim()) details.address = [
      [a.first_name, a.last_name].filter(Boolean).join(' '), a.address_1, a.address_2,
      [a.postcode, a.city].filter(Boolean).join(' '), a.country,
    ].filter((s): s is string => Boolean(s?.trim()))
    details.items = live.line_items.map(i => ({
      name: i.name, quantity: i.quantity, image: i.image?.src,
      amount: toMinor(Number(i.total)) + toMinor(Number(i.total_tax)),
    }))
    details.total = toMinor(Number(live.total))
  } catch {
    // The synced item names, quantities and customer-paid total are sufficient.
  }
  return details
}
