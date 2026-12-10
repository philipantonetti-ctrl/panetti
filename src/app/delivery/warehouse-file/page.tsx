import { redirect } from 'next/navigation'
import { currentUser } from '@/lib/auth/current-user'
import { canRunOperations } from '@/lib/auth/guard'
import { WarehouseFileClient } from './WarehouseFileClient'
import { trackingEmail } from '@/lib/warehouse/tracking-mail'
import { panettiSample } from '@/lib/warehouse/panetti-sample'

/** Same door as /delivery: the owner and the operations manager. */
export default async function WarehouseFilePage() {
  const user = await currentUser()
  if (!user) redirect('/login')
  if (!canRunOperations(user)) redirect('/portal')

  const sample = trackingEmail(panettiSample)
  return <WarehouseFileClient email={user.email} role={user.role === 'OPERATIONS' ? 'OPERATIONS' : 'ADMIN'} trackingSample={sample.html} />
}
