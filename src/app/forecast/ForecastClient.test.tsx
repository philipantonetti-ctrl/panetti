// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { ForecastClient } from './ForecastClient'

const pace = {
  year: 2026,
  month: 12,
  currency: 'USD',
  expectedLabel: 'Day 22 of 31',
  monthKind: 'current',
  planNote: 'The sales plan is stored as units per product, not per country.',
  kpis: {
    monthForecast: { units: 310, revenue: 310000 },
    expectedMtd: { units: 220, revenue: 220000 },
    actualMtd: { units: 200, revenue: 200000, varianceUnits: -20, variancePct: -9.1, varianceRevenue: -20000 },
    projected: { units: 282, revenue: 282000, vsForecast: 'behind' },
  },
  chart: [
    { day: 1, forecastPace: 10, actualCumulative: 8 },
    { day: 2, forecastPace: 20, actualCumulative: 18 },
  ],
  rows: [
    {
      sku: 'PANOVEN', product: 'Panetti Oven', country: 'NO',
      monthForecast: 310, expectedMtd: 220, actualMtd: 200, variance: -20, projectedEnd: 282,
    },
  ],
}

const budget = {
  year: 2027,
  years: [2027, 2026],
  currency: 'USD',
  months: Array.from({ length: 12 }, (_, i) => ({
    month: i + 1, units: i === 0 ? 120 : 0, revenue: i === 0 ? 120000 : 0, skuCount: i === 0 ? 1 : 0,
  })),
  totals: { units: 120, revenue: 120000, skuCount: 1 },
}

function stubFetch() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).includes('/api/forecast/budget')) return new Response(JSON.stringify(budget), { status: 200 })
    if (String(url).includes('/api/inventory/plan')) {
      return new Response(JSON.stringify({ years: [2027], year: 2027, rows: [], skus: [] }), { status: 200 })
    }
    return new Response(JSON.stringify(pace), { status: 200 })
  }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ForecastClient', () => {
  it('opens on Daily Pace with the four KPI cards and the SKU table', async () => {
    stubFetch()
    render(<ForecastClient />)
    expect(await screen.findByText('Projected Month-End')).toBeInTheDocument()
    expect(screen.getAllByText('Month Forecast').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Expected MTD').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Actual MTD').length).toBeGreaterThan(0)
    expect(screen.getByText('PANOVEN')).toBeInTheDocument()
    expect(screen.getByLabelText('Month')).toBeInTheDocument()
    expect(screen.getByLabelText('Brand')).toBeInTheDocument()
    expect(screen.getByLabelText('Country')).toBeInTheDocument()
  })

  it('shows the 2027 budget summary and the sales-plan upload', async () => {
    stubFetch()
    render(<ForecastClient />)
    fireEvent.click(screen.getByRole('tab', { name: '2027 Budget' }))
    expect(await screen.findByText('Forecast Units')).toBeInTheDocument()
    expect(screen.getByText('January')).toBeInTheDocument()
    expect(screen.getByLabelText('Sales forecast (.xlsx)')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByDisplayValue('2027')).toBeInTheDocument())
  })
})
