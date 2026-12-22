'use client'

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const PACE = 'var(--color-series-revenue)'
const ACTUAL = 'var(--color-series-profit)'

export type PacePoint = { day: number; forecastPace: number; actualCumulative: number | null }

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: { name: string; value: number | null; color: string }[]
  label?: number
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-[var(--radius-control)] bg-surface px-3 py-2 shadow-lg">
      <p className="text-[11px] font-semibold text-faint">Day {label}</p>
      {payload.map((row) => (
        <p key={row.name} className="mt-1 flex items-center gap-2 text-[12px]">
          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: row.color }} />
          <span className="text-muted">{row.name}</span>
          <span className="num ml-auto font-semibold text-ink">
            {row.value === null || row.value === undefined ? '—' : Math.round(row.value).toLocaleString('en-US')}
          </span>
        </p>
      ))}
    </div>
  )
}

export function PaceChart({ series }: { series: PacePoint[] }) {
  const hasPlan = series.some((p) => p.forecastPace > 0)
  const hasActual = series.some((p) => (p.actualCumulative ?? 0) > 0)

  if (!hasPlan && !hasActual) {
    return (
      <div className="flex h-[240px] items-center justify-center rounded-[var(--radius-card)] border border-line bg-surface">
        <p className="text-[13px] text-muted">No forecast or sales in this month yet.</p>
      </div>
    )
  }

  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[13px] font-semibold text-ink">Cumulative units this month</h2>
        <div className="flex items-center gap-4 text-[12px]">
          <span className="flex items-center gap-1.5 text-muted">
            <span aria-hidden="true" className="h-0.5 w-4 rounded-full border-t-2 border-dashed" style={{ borderColor: PACE }} />
            Forecast pace
          </span>
          <span className="flex items-center gap-1.5 text-muted">
            <span aria-hidden="true" className="h-0.5 w-4 rounded-full" style={{ background: ACTUAL }} />
            Actual cumulative
          </span>
        </div>
      </div>
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis
              dataKey="day"
              tick={{ fontSize: 11, fill: 'var(--color-muted)' }}
              axisLine={{ stroke: 'var(--color-line)' }}
              tickLine={false}
              minTickGap={16}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'var(--color-muted)' }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--color-decor)', strokeWidth: 1 }} />
            <Line
              type="linear"
              dataKey="forecastPace"
              name="Forecast pace"
              stroke={PACE}
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="linear"
              dataKey="actualCumulative"
              name="Actual cumulative"
              stroke={ACTUAL}
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
