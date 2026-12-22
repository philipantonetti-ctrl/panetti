import { redirect } from 'next/navigation'
import { AppShell, PageBody, PageHeader } from '@/components/shell/AppShell'
import { currentUser } from '@/lib/auth/current-user'
import { canRunOperations } from '@/lib/auth/guard'
import { ForecastClient } from './ForecastClient'

export const dynamic = 'force-dynamic'

export default async function ForecastPage() {
  const user = await currentUser()
  if (!canRunOperations(user)) redirect('/login')

  return (
    <AppShell email={user.email} role={user.role === 'OPERATIONS' ? 'OPERATIONS' : 'ADMIN'}>
      <PageHeader
        title="Forecast"
        subtitle="Daily sales pace against the uploaded plan, and the yearly budget."
      />
      <PageBody>
        <ForecastClient />
      </PageBody>
    </AppShell>
  )
}
