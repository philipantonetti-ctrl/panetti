import { redirect } from 'next/navigation'
import { currentUser } from '@/lib/auth/current-user'
import { UnitEconomicsClient } from './UnitEconomicsClient'

export const dynamic = 'force-dynamic'

export default async function UnitEconomicsPage() {
  const user = await currentUser()
  if (!user) redirect('/login')
  // Operations has Receivables and nothing else in Finance. Unit economics
  // is cost, margin and cash tied up - owner only, like Payouts.
  if (user.role === 'OPERATIONS') redirect('/finance')
  if (user.role !== 'ADMIN') redirect('/portal')

  return <UnitEconomicsClient email={user.email} />
}
