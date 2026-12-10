'use client'

import { useState, type FormEvent } from 'react'
import { carrierForShop } from '@/lib/warehouse/shop-carrier'

const field = 'mt-1 block w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2 text-sm text-ink'
type Preview = { to: string; html: string; subject: string }

export function TrackingEmailPanel({ sample }: { sample: string }) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [shop, setShop] = useState('panetti.no')
  const carrier = carrierForShop(shop)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const details = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch('/api/warehouse/tracking-email', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...details, action: preview ? 'send' : 'preview', recipient: preview?.to }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not process this tracking email.')
      if (data.status === 'preview') setPreview(data)
      else {
        setPreview(null)
        setMessage(data.status === 'already-sent' ? 'This tracking email was already sent.'
          : data.status === 'dry-run' || data.status === 'skipped' || data.status === 'waiting' ? (data.reason || data.status)
          : 'Tracking email sent.')
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not reach the server.')
      setPreview(null)
    } finally { setBusy(false) }
  }

  return <section className="mt-8 max-w-2xl border-t border-line pt-5">
    <h2 className="text-lg font-semibold text-ink">Tracking email</h2>
    <p className="mt-1 text-sm text-muted">Use the order reference from the S3PL delivery file. One link covers all parcels for that reference.</p>
    <details className="my-3 text-sm"><summary className="cursor-pointer text-ink">View sample email</summary>
      <iframe title="Sample tracking email" sandbox="" srcDoc={sample} className="mt-2 h-[420px] w-full border border-line" />
    </details>
    <form onSubmit={submit} onChange={() => { setPreview(null); setMessage('') }}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2 text-sm text-muted">
        <label>Webshop domain<input className={field} name="shop" value={shop} onChange={e => setShop(e.target.value)} required /></label>
        <label>Webshop order number<input className={field} name="orderNumber" required /></label>
        {carrier ? <label>Carrier<output className={field}>{carrier === 'BRING' ? 'Bring' : 'DHL'}</output></label> :
        <label>Carrier<select className={field} name="carrier" defaultValue="" required>
          <option value="" disabled>Select carrier</option><option value="BRING">Bring</option><option value="DHL">DHL</option>
        </select></label>}
        <label>S3PL order reference<input className={field} name="reference" placeholder="LEDTEK-…" required /></label>
      </fieldset>
      {preview && <div className="mt-4 text-sm"><p>To: {preview.to}</p><p>Subject: {preview.subject}</p>
        <iframe title="Customer tracking email" sandbox="" srcDoc={preview.html} className="mt-2 h-[420px] w-full border border-line" />
      </div>}
      <button disabled={busy} className="mt-3 rounded-[var(--radius-control)] bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {busy ? 'Working…' : preview ? 'Send tracking email' : 'Preview customer email'}
      </button>
      <p role="status" className="mt-2 text-sm text-ink">{message}</p>
    </form>
  </section>
}
