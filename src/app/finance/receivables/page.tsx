import { redirect } from 'next/navigation'
import { AppShell, PageBody, PageHeader } from '@/components/shell/AppShell'
import { FINANCE_TABS, PageTabs } from '@/components/shell/PageTabs'
import { currentUser } from '@/lib/auth/current-user'
import { canSeeProfit } from '@/lib/auth/guard'
import { db } from '@/lib/db'
import { FinanceClient } from '../FinanceClient'

export const dynamic = 'force-dynamic'

export default async function ReceivablesPage() {
  const user = await currentUser()
  if (!user) redirect('/login')
  // Operations already has Receivables at /finance. This address is the
  // owner's tab beside Unit economics, so he is sent back to his own page.
  if (user.role === 'OPERATIONS') redirect('/finance')
  if (!canSeeProfit(user)) redirect('/portal')

  const rows = await db.receivable.findMany({
    select: {
      referenceNumber: true, customerName: true, documentType: true,
      documentDate: true, dueDate: true, currency: true, balance: true,
    },
  })

  return (
    <AppShell email={user.email}>
      <PageHeader
        title="Finance"
        subtitle="What customers still owe us, straight from Visma. Webshop orders paid at the checkout are not counted."
      />
      <PageTabs tabs={FINANCE_TABS} />
      <PageBody>
        <FinanceClient
          rows={rows.map((r) => ({
            referenceNumber: r.referenceNumber,
            customerName: r.customerName,
            documentType: r.documentType,
            documentDate: r.documentDate.toISOString(),
            dueDate: r.dueDate?.toISOString() ?? null,
            currency: r.currency,
            balance: r.balance,
          }))}
          now={new Date().toISOString()}
        />
      </PageBody>
    </AppShell>
  )
}
