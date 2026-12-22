'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

/**
 * Two pages that belong together, shown as tabs rather than as two sidebar
 * entries.
 *
 * The sidebar is a list of places, and it grows every time a feature ships.
 * Where two screens are the same subject seen twice - the assistant reading
 * the business, and the assistant answering customers - they cost one entry
 * and a tab, not two entries.
 */

export type Tab = { href: string; label: string }

export function PageTabs({ tabs }: { tabs: Tab[] }) {
  const pathname = usePathname()

  return (
    <nav aria-label="Section" className="flex gap-1 border-b border-line px-6">
      {tabs.map((tab) => {
        // Exact match: /advisor must not light up while /advisor/support is
        // the page being read.
        const active = pathname === tab.href
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 py-2.5 text-[13px] transition-colors duration-150 motion-reduce:transition-none ${
              active
                ? 'border-accent font-semibold text-ink'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}


/**
 * Marketing's two screens: money spent on ads, and the email campaigns from
 * Klaviyo. One sidebar entry, two tabs - the same trade the assistant made.
 */
export const MARKETING_TABS: Tab[] = [
  { href: '/marketing', label: 'Advertising' },
  { href: '/marketing/email', label: 'Email' },
]

/**
 * Finance's three screens. Unit economics is first because that is the
 * owner's default when he opens Finance; Receivables and Payouts follow.
 * Operations never sees this list - his Finance page is Receivables alone.
 */
export const FINANCE_TABS: Tab[] = [
  { href: '/finance/unit-economics', label: 'Unit economics' },
  { href: '/finance/receivables', label: 'Receivables' },
  { href: '/finance/payouts', label: 'Payouts' },
]

/**
 * Delivery's three screens: the figures, the parcels a person has to place,
 * and the warehouse files. The last two are the daily chores, and they sat
 * as two sections under a long page of figures; a tab each puts them one
 * click from the sidebar. Neither depends on the shop and date filters.
 */
export const DELIVERY_TABS: Tab[] = [
  { href: '/delivery', label: 'Delivery' },
  { href: '/delivery/unmatched', label: 'Unmatched parcels' },
  { href: '/delivery/imports', label: 'Recent imports' },
  { href: '/delivery/warehouse-file', label: 'Warehouse file' },
]

/**
 * Ambassadors' two screens: who sold what, and the roster where one is added,
 * handed an invite link and given their codes. The roster is a chore, not a
 * figure, and it sat under the statistics on one page - Delivery's trade.
 */
export const AMBASSADOR_TABS: Tab[] = [
  { href: '/ambassadors', label: 'Ambassadors' },
  { href: '/ambassadors/add', label: 'Add an ambassador' },
  // "The shop says 15, Panetti says 13": every order on one code, and why.
  { href: '/ambassadors/codes', label: 'Check a code' },
]

/**
 * Payout settings' two screens: connecting each shop's Dintero account, and
 * posting those payouts into Visma. The Visma card sat at the bottom of a
 * long list of shop cards - a tab puts it one click from the sidebar.
 */
export const PAYOUT_SETTINGS_TABS: Tab[] = [
  { href: '/settings/payouts', label: 'Dintero' },
  { href: '/settings/payouts/visma', label: 'Visma posting' },
]
