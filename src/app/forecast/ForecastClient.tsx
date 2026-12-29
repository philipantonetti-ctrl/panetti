'use client'

import { useEffect, useMemo, useState } from 'react'
import { formatMoney } from '@/lib/money'
import { SalesForecastClient } from '@/app/inventory/sales-forecast/SalesForecastClient'
import { PaceChart, type PacePoint } from './PaceChart'

const BRANDS = ['All', 'Panetti', 'Mazzetti'] as const
const COUNTRIES = ['All', 'NO', 'SE', 'DK', 'FI', 'DE'] as const
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const YEARS = [2026, 2027]
const INPUT =
  'rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2 text-sm text-ink'

type PaceView = {
  year: number
  month: number
  currency: string
  expectedLabel: string
  monthKind: 'past' | 'current' | 'future'
  planNote: string
  kpis: {
    monthForecast: { units: number; revenue: number }
    expectedMtd: { units: number; revenue: number }
    actualMtd: {
      units: number
      revenue: number
      varianceUnits: number
      variancePct: number | null
      varianceRevenue: number
    }
    projected: { units: number; revenue: number; vsForecast: 'ahead' | 'on' | 'behind' }
  }
  chart: PacePoint[]
  rows: {
    sku: string
    product: string
    country: string
    monthForecast: number
    expectedMtd: number
    actualMtd: number
    variance: number
    projectedEnd: number
  }[]
}

type BudgetView = {
  year: number
  years: number[]
  currency: string
  months: { month: number; units: number; revenue: number | null; skuCount: number }[]
  totals: { units: number; revenue: number | null; skuCount: number }
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

function signed(n: number, digits = 0): string {
  const v = digits === 0 ? Math.round(n) : n
  const body = digits === 0 ? Math.abs(v).toLocaleString('en-US') : Math.abs(v).toFixed(digits)
  if (v > 0) return `+${body}`
  if (v < 0) return `−${body}`
  return body
}

function VarianceBadge({ units, pct }: { units: number; pct: number | null }) {
  const tone = units > 0 ? 'text-gain' : units < 0 ? 'text-loss' : 'text-muted'
  return (
    <span className={`num font-semibold ${tone}`}>
      {signed(units)}
      {pct === null ? '' : ` / ${signed(pct, 1)}%`}
    </span>
  )
}

function KpiCard({
  label,
  units,
  revenue,
  currency,
  hint,
  extra,
  tone,
}: {
  label: string
  units: number
  revenue: number
  currency: string
  hint?: string
  extra?: React.ReactNode
  tone?: string
}) {
  return (
    <div className="min-w-0 flex-1 px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={`num mt-1 text-xl font-semibold ${tone ?? 'text-ink'}`}>{fmt(units)} units</p>
      <p className="num mt-0.5 text-[13px] text-muted">{formatMoney(revenue, currency)} ex VAT</p>
      {hint && <p className="mt-1 text-[12px] text-faint">{hint}</p>}
      {extra}
    </div>
  )
}

function monthOptions() {
  return YEARS.flatMap((year) => MONTHS.map((label, i) => ({ year, month: i + 1, label: `${label} ${year}` })))
}

export function ForecastClient() {
  const now = useMemo(() => new Date(), [])
  const defaultYear = YEARS.includes(now.getUTCFullYear() as 2026 | 2027) ? now.getUTCFullYear() : 2026
  const [tab, setTab] = useState<'pace' | 'budget'>('pace')
  const [year, setYear] = useState(defaultYear)
  const [month, setMonth] = useState(now.getUTCMonth() + 1)
  const [brand, setBrand] = useState<(typeof BRANDS)[number]>('All')
  const [country, setCountry] = useState<(typeof COUNTRIES)[number]>('All')
  const [pace, setPace] = useState<PaceView | null>(null)
  const [budgetYear, setBudgetYear] = useState(2027)
  const [budget, setBudget] = useState<BudgetView | null>(null)
  const [error, setError] = useState('')
  const [sort, setSort] = useState<'forecast' | 'variance'>('forecast')

  useEffect(() => {
    if (tab !== 'pace') return
    const ctrl = new AbortController()
    fetch(`/api/forecast/pace?year=${year}&month=${month}&brand=${brand}&country=${country}`, { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json().catch(() => null)
        if (!r.ok) throw new Error(body?.error ?? 'Could not load the sales pace')
        setError('')
        setPace(body as PaceView)
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setError(e.message)
      })
    return () => ctrl.abort()
  }, [tab, year, month, brand, country])

  useEffect(() => {
    if (tab !== 'budget') return
    const ctrl = new AbortController()
    fetch(`/api/forecast/budget?year=${budgetYear}`, { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json().catch(() => null)
        if (!r.ok) throw new Error(body?.error ?? 'Could not load the sales budget')
        setError('')
        setBudget(body as BudgetView)
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setError(e.message)
      })
    return () => ctrl.abort()
  }, [tab, budgetYear])

  const rows = useMemo(() => {
    if (!pace) return []
    const copy = [...pace.rows]
    if (sort === 'variance') copy.sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance))
    else copy.sort((a, b) => b.monthForecast - a.monthForecast)
    return copy
  }, [pace, sort])

  const projectedTone =
    pace?.kpis.projected.vsForecast === 'behind'
      ? pace.kpis.projected.units < pace.kpis.monthForecast.units * 0.9
        ? 'text-loss'
        : 'text-warn'
      : 'text-gain'

  return (
    <div className="space-y-5">
      <div role="tablist" className="flex flex-wrap gap-1">
        {(
          [
            ['pace', 'Daily Pace'],
            ['budget', '2027 Budget'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-[var(--radius-control)] px-3 py-1.5 text-[13px] transition-colors duration-150 ${
              tab === id ? 'bg-accent-soft font-semibold text-accent-ink' : 'text-muted hover:bg-panel hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-loss">{error}</p>}

      {tab === 'pace' && (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-muted">
              Month
              <select
                aria-label="Month"
                className={INPUT}
                value={`${year}-${month}`}
                onChange={(e) => {
                  const [y, m] = e.target.value.split('-').map(Number)
                  setYear(y)
                  setMonth(m)
                }}
              >
                {monthOptions().map((o) => (
                  <option key={`${o.year}-${o.month}`} value={`${o.year}-${o.month}`}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-muted">
              Brand
              <select aria-label="Brand" className={INPUT} value={brand} onChange={(e) => setBrand(e.target.value as typeof brand)}>
                {BRANDS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-muted">
              Country
              <select aria-label="Country" className={INPUT} value={country} onChange={(e) => setCountry(e.target.value as typeof country)}>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>

          {pace && (
            <>
              <section className="flex flex-wrap divide-x divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
                <KpiCard
                  label="Month Forecast"
                  units={pace.kpis.monthForecast.units}
                  revenue={pace.kpis.monthForecast.revenue}
                  currency={pace.currency}
                />
                <KpiCard
                  label="Expected MTD"
                  units={pace.kpis.expectedMtd.units}
                  revenue={pace.kpis.expectedMtd.revenue}
                  currency={pace.currency}
                  hint={pace.expectedLabel}
                />
                <KpiCard
                  label="Actual MTD"
                  units={pace.kpis.actualMtd.units}
                  revenue={pace.kpis.actualMtd.revenue}
                  currency={pace.currency}
                  extra={
                    <p className="mt-1 text-[12px]">
                      vs expected <VarianceBadge units={pace.kpis.actualMtd.varianceUnits} pct={pace.kpis.actualMtd.variancePct} />
                    </p>
                  }
                />
                <KpiCard
                  label="Projected Month-End"
                  units={pace.kpis.projected.units}
                  revenue={pace.kpis.projected.revenue}
                  currency={pace.currency}
                  tone={pace.monthKind === 'future' ? 'text-muted' : projectedTone}
                  hint={
                    pace.monthKind === 'future'
                      ? 'Month has not started'
                      : pace.kpis.projected.vsForecast === 'behind'
                        ? 'Behind the month forecast'
                        : 'On or above the month forecast'
                  }
                />
              </section>

              <PaceChart series={pace.chart} />

              <p className="text-[13px] text-muted">{pace.planNote}</p>

              <section className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <h2 className="text-[13px] font-semibold text-ink">SKU × Country</h2>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setSort('forecast')}
                      className={`rounded-[var(--radius-control)] px-2.5 py-1 text-[12px] ${sort === 'forecast' ? 'bg-accent-soft font-semibold text-accent-ink' : 'text-muted hover:bg-panel'}`}
                    >
                      Largest forecast
                    </button>
                    <button
                      type="button"
                      onClick={() => setSort('variance')}
                      className={`rounded-[var(--radius-control)] px-2.5 py-1 text-[12px] ${sort === 'variance' ? 'bg-accent-soft font-semibold text-accent-ink' : 'text-muted hover:bg-panel'}`}
                    >
                      Largest variance
                    </button>
                  </div>
                </div>
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-y border-line bg-panel text-left text-muted">
                      <th className="px-4 py-2 font-medium">SKU</th>
                      <th className="px-4 py-2 font-medium">Product</th>
                      <th className="px-4 py-2 font-medium">Country</th>
                      <th className="px-4 py-2 text-right font-medium">Month Forecast</th>
                      <th className="px-4 py-2 text-right font-medium">Expected MTD</th>
                      <th className="px-4 py-2 text-right font-medium">Actual MTD</th>
                      <th className="px-4 py-2 text-right font-medium">Variance</th>
                      <th className="px-4 py-2 text-right font-medium">Projected End</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-4 py-6 text-center text-muted">
                          No forecast or sales for these filters. Upload a sales plan on the 2027 Budget tab.
                        </td>
                      </tr>
                    )}
                    {rows.map((r) => (
                      <tr key={`${r.sku}-${r.country}-${r.product}`} className="border-b border-line last:border-0">
                        <td className="px-4 py-2 font-medium text-ink">{r.sku}</td>
                        <td className="px-4 py-2 text-ink">{r.product}</td>
                        <td className="px-4 py-2 text-ink">{r.country}</td>
                        <td className="num px-4 py-2 text-right">{fmt(r.monthForecast)}</td>
                        <td className="num px-4 py-2 text-right">{fmt(r.expectedMtd)}</td>
                        <td className="num px-4 py-2 text-right">{fmt(r.actualMtd)}</td>
                        <td className="px-4 py-2 text-right">
                          <VarianceBadge units={r.variance} pct={r.expectedMtd === 0 ? (r.actualMtd === 0 ? 0 : null) : (r.variance / r.expectedMtd) * 100} />
                        </td>
                        <td className="num px-4 py-2 text-right">{fmt(r.projectedEnd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          )}
        </>
      )}

      {tab === 'budget' && (
        <div className="space-y-5">
          <div className="flex gap-1">
            {[2027, 2026].map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setBudgetYear(y)}
                aria-current={budgetYear === y ? 'page' : undefined}
                className={`rounded-[var(--radius-control)] px-3 py-1.5 text-[13px] ${
                  budgetYear === y ? 'bg-accent-soft font-semibold text-accent-ink' : 'text-muted hover:bg-panel'
                }`}
              >
                {y}
              </button>
            ))}
          </div>

          {budget && (
            <section className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-panel text-left text-muted">
                    <th className="px-4 py-2 font-medium">Month</th>
                    <th className="px-4 py-2 text-right font-medium">Forecast Units</th>
                    <th className="px-4 py-2 text-right font-medium">Forecast Revenue</th>
                    <th className="px-4 py-2 text-right font-medium">SKU count</th>
                  </tr>
                </thead>
                <tbody>
                  {budget.months.map((m) => (
                    <tr key={m.month} className="border-b border-line last:border-0">
                      <td className="px-4 py-2 text-ink">{MONTHS[m.month - 1]}</td>
                      <td className="num px-4 py-2 text-right">{fmt(m.units)}</td>
                      <td className="num px-4 py-2 text-right">
                        {m.revenue === null ? '—' : formatMoney(m.revenue, budget.currency)}
                      </td>
                      <td className="num px-4 py-2 text-right">{fmt(m.skuCount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-panel font-semibold">
                    <td className="px-4 py-2 text-ink">Total</td>
                    <td className="num px-4 py-2 text-right">{fmt(budget.totals.units)}</td>
                    <td className="num px-4 py-2 text-right">
                      {budget.totals.revenue === null ? '—' : formatMoney(budget.totals.revenue, budget.currency)}
                    </td>
                    <td className="num px-4 py-2 text-right">{fmt(budget.totals.skuCount)}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-[13px] font-semibold text-ink">Upload sales plan</h2>
            <p className="mb-3 text-[13px] text-muted">
              Upload the sales budget Excel file here. The same import Inventory already uses; uploading a year replaces that year.
            </p>
            <SalesForecastClient key={budgetYear} defaultYear={budgetYear} hideYears />
          </section>
        </div>
      )}
    </div>
  )
}
