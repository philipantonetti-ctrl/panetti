'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { AppShell, PageBody, PageHeader } from '@/components/shell/AppShell'
import { FINANCE_TABS, PageTabs } from '@/components/shell/PageTabs'
import { formatMoney, formatMoneyWhole } from '@/lib/money'
import { COUNTRY_LABEL, MARKET_COUNTRIES } from '@/lib/unit-economics/country'

type Period = '30d' | '90d'
type Country = 'all' | (typeof MARKET_COUNTRIES)[number]

type Kpis = {
  merInclVat: number | null
  merExVat: number | null
  blendedCpo: number | null
  maxCac: number | null
  refundRate: number
  contributionAfterAds: number
  cashTiedUp: number
}

type SkuRow = {
  sku: string
  name: string
  sellingPrice: number | null
  sellingPriceMissing: boolean
  landedCogs: number | null
  costMissing: boolean
  fulfillmentAndFee: number | null
  contribution: number | null
  contributionPct: number | null
  breakEvenRoas: number | null
  maxCac: number | null
}

type InventoryRow = {
  sku: string
  name: string
  onHand: number | null
  landedCogs: number | null
  cashTiedUp: number | null
  daysOfCover: number | null
}

type Alert = { kind: 'reorder' | 'overdue_po'; sku: string; name: string; message: string }

type Settings = {
  targetContributionMargin: number
  refundRateAssumption: number
  vatRates: Record<string, number>
}

type Payload = {
  displayCurrency: string
  period: Period
  country: Country
  kpis: Kpis
  skus: SkuRow[]
  inventory: InventoryRow[]
  alerts: Alert[]
  missingCostSkus: number
  settings: Settings
  shops: { id: string; name: string; country: string | null }[]
}

const pct = (n: number) => `${(n * 100).toFixed(1)}%`
const ratio = (n: number | null) => (n === null ? '—' : n.toFixed(2))
const moneyOrDash = (n: number | null, currency: string) =>
  n === null ? '—' : formatMoney(n, currency)

function Kpi({
  label,
  value,
  hint,
  tone,
  hero,
}: {
  label: string
  value: ReactNode
  hint?: string
  tone?: 'gain' | 'loss'
  hero?: boolean
}) {
  return (
    <div className="min-w-0 bg-surface px-4 py-4">
      <p className="text-[11px] font-medium uppercase tracking-wide text-faint">{label}</p>
      <div
        className={`num mt-1 font-semibold tabular-nums ${hero ? 'text-[1.35rem] leading-tight sm:text-[1.5rem]' : 'text-[15px] leading-snug'} ${
          tone === 'gain' ? 'text-gain' : tone === 'loss' ? 'text-loss' : 'text-ink'
        }`}
      >
        {value}
      </div>
      {hint && <p className="mt-1 text-[12px] leading-snug text-muted">{hint}</p>}
    </div>
  )
}

export function UnitEconomicsClient({ email }: { email: string }) {
  const [period, setPeriod] = useState<Period>('30d')
  const [country, setCountry] = useState<Country>('NO')
  const [data, setData] = useState<Payload | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [targetPct, setTargetPct] = useState('30')
  const [refundPct, setRefundPct] = useState('5')

  useEffect(() => {
    const params = new URLSearchParams({ period, country })
    const ctrl = new AbortController()
    fetch(`/api/finance/unit-economics?${params}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not load unit economics'))))
      .then((body: Payload) => {
        setData(body)
        setError('')
        setTargetPct(String(Math.round(body.settings.targetContributionMargin * 1000) / 10))
        setRefundPct(String(Math.round(body.settings.refundRateAssumption * 1000) / 10))
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setError(e.message)
      })
    return () => ctrl.abort()
  }, [period, country])

  async function saveSettings() {
    setSaving(true)
    setSaved(false)
    try {
      const res = await fetch('/api/finance/unit-economics', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetContributionMargin: Number(targetPct) / 100,
          refundRateAssumption: Number(refundPct) / 100,
        }),
      })
      if (!res.ok) throw new Error('Could not save formula settings')
      const params = new URLSearchParams({ period, country })
      const again = await fetch(`/api/finance/unit-economics?${params}`)
      if (again.ok) setData(await again.json())
      setSaved(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save formula settings')
    } finally {
      setSaving(false)
    }
  }

  const currency = data?.displayCurrency ?? 'NOK'
  const k = data?.kpis
  const contributionTone =
    k && k.contributionAfterAds < 0 ? 'loss' : k && k.contributionAfterAds > 0 ? 'gain' : undefined

  return (
    <AppShell email={email}>
      <PageHeader
        title="Finance"
        subtitle="Whether each product actually earns its keep after landed cost, shipping, fees and ads."
      >
        <div className="flex rounded-[var(--radius-control)] border border-line bg-surface p-0.5">
          {(['30d', '90d'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-[6px] px-3 py-1.5 text-[13px] ${
                period === p ? 'bg-accent-soft font-semibold text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {p === '30d' ? '30 days' : '90 days'}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-[13px] text-muted">
          Market
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value as Country)}
            className="rounded-[var(--radius-control)] border border-line bg-surface px-2 py-1.5 text-[13px] text-ink"
          >
            <option value="NO">Norway</option>
            {MARKET_COUNTRIES.filter((c) => c !== 'NO').map((c) => (
              <option key={c} value={c}>
                {COUNTRY_LABEL[c]}
              </option>
            ))}
            <option value="all">All shops</option>
          </select>
        </label>
      </PageHeader>
      <PageTabs tabs={FINANCE_TABS} />
      <PageBody>
        {error ? (
          <p className="rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3 text-[13px] text-loss">
            {error}
          </p>
        ) : !data || !k ? (
          <div className="skeleton h-[240px] w-full" style={{ borderRadius: 'var(--radius-card)' }} />
        ) : (
          <div className="space-y-6">
            <div
              data-testid="unit-economics-kpis"
              className="grid grid-cols-1 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line sm:grid-cols-2 lg:grid-cols-3"
            >
              <Kpi
                hero
                label="Contribution after ads"
                value={formatMoneyWhole(k.contributionAfterAds, currency)}
                tone={contributionTone}
                hint="Net revenue minus landed COGS, shipping, fees and ads"
              />
              <Kpi label="MER incl. VAT" value={ratio(k.merInclVat)} hint="Gross revenue / ad spend" />
              <Kpi label="MER ex VAT" value={ratio(k.merExVat)} hint="Net revenue / ad spend" />
              <Kpi
                label="CPO vs max CAC"
                value={
                  k.blendedCpo === null ? (
                    '—'
                  ) : (
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                      <span className="whitespace-nowrap">{formatMoney(k.blendedCpo, currency)}</span>
                      <span className="text-muted">/</span>
                      <span className="whitespace-nowrap">{moneyOrDash(k.maxCac, currency)}</span>
                    </span>
                  )
                }
                hint="Ad spend per order, against what an order can afford"
              />
              <Kpi label="Refund rate" value={pct(k.refundRate)} hint="Refunded orders in this period" />
              <Kpi
                label="Cash in inventory"
                value={formatMoneyWhole(k.cashTiedUp, currency)}
                hint="On-hand units × landed COGS"
              />
            </div>

            {data.missingCostSkus > 0 && (
              <p className="text-[13px] text-warn">
                {data.missingCostSkus} {data.missingCostSkus === 1 ? 'SKU has' : 'SKUs have'} no
                product cost yet — contribution is left blank rather than treated as free.
              </p>
            )}

            {data.alerts.length > 0 && (
              <section>
                <h2 className="mb-2 text-[15px] font-semibold text-ink">Urgent reorder and overdue POs</h2>
                <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
                  {data.alerts.map((a) => (
                    <li key={`${a.kind}-${a.sku}`} className="flex min-w-0 flex-wrap items-baseline gap-x-3 px-4 py-2.5 text-[13px]">
                      <span className="shrink-0 font-medium text-ink">{a.sku}</span>
                      <span className="min-w-0 text-muted">{a.name}</span>
                      <span className={`min-w-0 ${a.kind === 'overdue_po' ? 'text-loss' : 'text-warn'}`}>{a.message}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h2 className="mb-2 text-[15px] font-semibold text-ink">Per-SKU unit economics</h2>
              {data.skus.length === 0 ? (
                <p className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-[13px] text-muted">
                  No products in this market yet. Connect a shop or pick All shops.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
                  <table className="w-full text-[13px]">
                    <thead>
                      <tr className="border-b border-line bg-panel text-left text-[11px] font-medium uppercase tracking-wide text-faint">
                        <th className="px-4 py-2.5">SKU</th>
                        <th className="px-3 py-2.5">Product</th>
                        <th className="num px-3 py-2.5 text-right">Selling price</th>
                        <th className="num px-3 py-2.5 text-right">Landed COGS</th>
                        <th className="num px-3 py-2.5 text-right">Ship + fee</th>
                        <th className="num px-3 py-2.5 text-right">Contribution</th>
                        <th className="num px-3 py-2.5 text-right">Margin</th>
                        <th className="num px-3 py-2.5 text-right">Break-even ROAS</th>
                        <th className="num px-4 py-2.5 text-right">Max CAC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.skus.map((s) => (
                        <tr key={s.sku} className="border-b border-line last:border-0">
                          <td className="px-4 py-2.5 font-medium text-ink">{s.sku}</td>
                          <td className="px-3 py-2.5 text-muted">{s.name}</td>
                          <td className="num px-3 py-2.5 text-right">
                            {s.sellingPriceMissing ? (
                              <span className="text-warn">missing</span>
                            ) : (
                              moneyOrDash(s.sellingPrice, currency)
                            )}
                          </td>
                          <td className="num px-3 py-2.5 text-right">
                            {s.costMissing ? (
                              <span className="text-warn">missing</span>
                            ) : (
                              moneyOrDash(s.landedCogs, currency)
                            )}
                          </td>
                          <td className="num px-3 py-2.5 text-right">{moneyOrDash(s.fulfillmentAndFee, currency)}</td>
                          <td
                            className={`num px-3 py-2.5 text-right ${
                              s.contribution !== null && s.contribution < 0 ? 'text-loss' : 'text-ink'
                            }`}
                          >
                            {s.contribution !== null && s.contribution < 0 ? '−' : ''}
                            {s.contribution === null
                              ? '—'
                              : formatMoney(Math.abs(s.contribution), currency)}
                          </td>
                          <td className="num px-3 py-2.5 text-right">
                            {s.contributionPct === null ? '—' : pct(s.contributionPct)}
                          </td>
                          <td className="num px-3 py-2.5 text-right">{ratio(s.breakEvenRoas)}</td>
                          <td className="num px-4 py-2.5 text-right">{moneyOrDash(s.maxCac, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section>
              <h2 className="mb-2 text-[15px] font-semibold text-ink">Inventory and cash tied up</h2>
              <p className="mb-2 text-[12px] text-muted">
                Stock is one warehouse mirrored across shops, so this table is not cut by market.
              </p>
              {data.inventory.length === 0 ? (
                <p className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-[13px] text-muted">
                  No stocked products yet. Inventory cash starts computing once Visma or a shop reports units on hand.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
                  <table className="w-full text-[13px]">
                    <thead>
                      <tr className="border-b border-line bg-panel text-left text-[11px] font-medium uppercase tracking-wide text-faint">
                        <th className="px-4 py-2.5">SKU</th>
                        <th className="px-3 py-2.5">Product</th>
                        <th className="num px-3 py-2.5 text-right">On hand</th>
                        <th className="num px-3 py-2.5 text-right">Landed COGS</th>
                        <th className="num px-3 py-2.5 text-right">Cash tied up</th>
                        <th className="num px-4 py-2.5 text-right">Days of cover</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.inventory.map((r) => (
                        <tr key={r.sku} className="border-b border-line last:border-0">
                          <td className="px-4 py-2.5 font-medium text-ink">{r.sku}</td>
                          <td className="px-3 py-2.5 text-muted">{r.name}</td>
                          <td className="num px-3 py-2.5 text-right">{r.onHand === null ? '—' : r.onHand}</td>
                          <td className="num px-3 py-2.5 text-right">{moneyOrDash(r.landedCogs, currency)}</td>
                          <td className="num px-3 py-2.5 text-right">{moneyOrDash(r.cashTiedUp, currency)}</td>
                          <td className="num px-4 py-2.5 text-right">
                            {r.daysOfCover === null ? '—' : r.daysOfCover}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
              <h2 className="text-[15px] font-semibold text-ink">Formula settings</h2>
              <p className="mt-1 text-[12px] text-muted">
                Target margin {pct(data.settings.targetContributionMargin)}. VAT defaults: NO/SE/DK{' '}
                {data.settings.vatRates.NO}%, FI {data.settings.vatRates.FI}%, DE {data.settings.vatRates.DE}%.
              </p>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-[13px] text-muted">
                  Target contribution margin %
                  <input
                    type="number"
                    min={0}
                    max={95}
                    step={0.5}
                    value={targetPct}
                    onChange={(e) => setTargetPct(e.target.value)}
                    className="mt-1 block w-28 rounded-[var(--radius-control)] border border-line px-2 py-1.5 text-[13px] text-ink"
                  />
                </label>
                <label className="text-[13px] text-muted">
                  Refund-rate assumption %
                  <input
                    type="number"
                    min={0}
                    max={95}
                    step={0.5}
                    value={refundPct}
                    onChange={(e) => setRefundPct(e.target.value)}
                    className="mt-1 block w-28 rounded-[var(--radius-control)] border border-line px-2 py-1.5 text-[13px] text-ink"
                  />
                </label>
                <button
                  type="button"
                  onClick={saveSettings}
                  disabled={saving}
                  className="rounded-[var(--radius-control)] bg-ink px-3 py-1.5 text-[13px] font-medium text-white disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save settings'}
                </button>
                {saved && <p className="text-[13px] text-muted">Saved.</p>}
              </div>
            </section>
          </div>
        )}
      </PageBody>
    </AppShell>
  )
}
