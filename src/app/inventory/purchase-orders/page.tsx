import { redirect } from 'next/navigation'
import { AppShell, PageBody, PageHeader } from '@/components/shell/AppShell'
import { currentUser } from '@/lib/auth/current-user'
import { canRunOperations } from '@/lib/auth/guard'
import { db } from '@/lib/db'
import { catalogueOf, imageOf, imagesOf, nameOf, namedFromSource } from '@/lib/inventory/sources'
import { poNumberOf } from '@/lib/visma/po-files'
import { InventoryTabs } from '../InventoryTabs'
import { PurchaseOrdersClient } from './PurchaseOrdersClient'

export const dynamic = 'force-dynamic'

export default async function PurchaseOrdersPage() {
  const user = await currentUser()
  if (!canRunOperations(user)) redirect('/login')

  const [orders, items, sourceProducts, sourceShops] = await Promise.all([
    db.purchaseOrder.findMany({
      orderBy: { orderedAt: 'desc' },
      include: { item: { select: { sku: true, name: true } } },
    }),
    db.supplyItem.findMany({ where: { active: true }, orderBy: { name: 'asc' } }),
    // What the stock-source shops call each product, as the Forecast and
    // lead-times tabs both read it. `SupplyItem.name` is a snapshot taken from
    // whichever shop synced first and never updated, so without this the picker
    // offers Norwegian products under their Finnish and Swedish names - the same
    // complaint, one tab along.
    db.product.findMany({
      where: { shop: { active: true, stockSource: true } },
      select: { sku: true, name: true, imageUrl: true },
    }),
    db.shop.count({ where: { active: true, stockSource: true } }),
  ])

  const catalogue = sourceShops > 0 ? catalogueOf(sourceProducts) : null
  // Not gated on `sourceShops` the way the catalogue is. A missing name has a
  // fallback worth reaching for - the stored one - so that decision has to be
  // made deliberately; a missing photo has none, and with no source shops this
  // query returns nothing anyway, so the map is empty and every row draws the
  // placeholder. Same rule the Forecast and Stock tabs already use.
  const images = imagesOf(sourceProducts)

  // Deliberately NOT scoped to what those shops carry, unlike the lead-times
  // list. A purchase order for something only Sweden lists is a real purchase
  // order - PC-AF-BOWL sold this quarter - and putting it behind a drawer would
  // add friction to recording an order without preventing a single mistake. The
  // names are the whole fix here.
  const named = namedFromSource(items, catalogue)

  return (
    <AppShell email={user.email} role={user.role === 'OPERATIONS' ? 'OPERATIONS' : 'ADMIN'}>
      {/* "What is on the water" until 2026-08-18, which was wrong about most of
          the page and jargon besides. Measured that day: of 271 rows, 246 were
          already received and 25 still coming - so the old subtitle described
          9% of what the reader was looking at, in a trade phrase for goods in
          transit that means nothing to someone reading English as a second
          language. The three sibling tabs each say plainly what their page is
          ("What each shop says is on the shelf", "Who makes what, and how long
          it takes"); this one now does too, and names both halves because the
          page holds both. */}
      <PageHeader
        title="Inventory and forecasting"
        subtitle="What you have ordered, and what is still coming."
      />
      <PageBody>
        <div className="mb-5"><InventoryTabs /></div>
        <PurchaseOrdersClient
          orders={orders.map((o) => ({
            id: o.id, quantity: o.quantity,
            receivedQuantity: o.receivedQuantity,
            externalId: o.externalId,
            vismaOpen: o.vismaOpen,
            poNumber: poNumberOf(o),
            supplierRef: o.supplierRef,
            orderedAt: o.orderedAt.toISOString(),
            eta: o.eta?.toISOString() ?? null,
            receivedAt: o.receivedAt?.toISOString() ?? null,
            // An order already on the water is named the same way as the picker
            // it was chosen from. Two names for one product on one page is worse
            // than one stale name.
            item: {
              ...o.item,
              name: nameOf(catalogue, o.item),
              // A purchase order names a SupplyItem, and only a Product carries a
              // picture, so the photo is looked up by SKU exactly as the name is.
              imageUrl: imageOf(images, o.item),
            },
          }))}
          items={named.map((i) => ({ id: i.id, sku: i.sku, name: i.name }))}
          // Supplier invoices print what we paid, so the files are the owner's.
          canSeeFiles={user.role === 'ADMIN'}
        />
      </PageBody>
    </AppShell>
  )
}
