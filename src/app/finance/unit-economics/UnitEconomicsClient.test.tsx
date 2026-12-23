// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  usePathname: () => '/finance/unit-economics',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const { UnitEconomicsClient } = await import('./UnitEconomicsClient')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const payload = {
  displayCurrency: 'NOK',
  preset: 'last_30_days',
  from: '2026-11-23',
  to: '2026-12-22',
  country: 'NO',
  shopId: 'panetti-no',
  days: [
    {
      date: '2026-12-22',
      orders: 3,
      grossRevenue: 200000,
      netRevenue: 160000,
      adSpend: 40000,
      merInclVat: 5,
      merExVat: 4,
      cpo: 13333,
      refundRate: 0.05,
      contributionAfterAds: 80000,
    },
    {
      date: '2026-12-21',
      orders: 1,
      grossRevenue: 50000,
      netRevenue: 40000,
      adSpend: 10000,
      merInclVat: 5,
      merExVat: 4,
      cpo: 10000,
      refundRate: 0,
      contributionAfterAds: 20000,
    },
  ],
  kpis: {
    merInclVat: 5,
    merExVat: 4,
    blendedCpo: 97681,
    maxCac: 249284,
    refundRate: 0.05,
    contributionAfterAds: 260454200,
    cashTiedUp: 889532500,
  },
  skus: [
    {
      sku: 'OVEN',
      name: 'Pizza oven',
      sellingPrice: 100000,
      sellingPriceMissing: false,
      landedCogs: 44000,
      costMissing: false,
      fulfillmentAndFee: 7500,
      contribution: 48500,
      contributionPct: 0.485,
      breakEvenRoas: 2.06,
      maxCac: 48500,
    },
  ],
  inventory: [
    {
      sku: 'OVEN',
      name: 'Pizza oven',
      onHand: 10,
      landedCogs: 44000,
      cashTiedUp: 440000,
      daysOfCover: 30,
    },
  ],
  alerts: [{ kind: 'reorder', sku: 'OVEN', name: 'Pizza oven', message: 'Order 20 units by 2026-07-20' }],
  missingCostSkus: 0,
  settings: {
    targetContributionMargin: 0.3,
    refundRateAssumption: 0.05,
    vatRates: { NO: 25, SE: 25, DK: 25, FI: 25.5, DE: 19 },
  },
  shops: [
    { id: 'panetti-no', name: 'Panetti Norway', country: 'NO' },
    { id: 'mazzetti-no', name: 'Mazzetti.no', country: 'NO' },
  ],
}

describe('UnitEconomicsClient', () => {
  it('shows the six headline figures, the SKU table and a reorder alert', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })),
    )
    render(<UnitEconomicsClient email="owner@test.local" />)

    await waitFor(() => {
      expect(screen.getAllByText('Contribution after ads').length).toBeGreaterThan(0)
    })
    expect(screen.getAllByText('MER incl. VAT').length).toBeGreaterThan(0)
    expect(screen.getAllByText('MER ex VAT').length).toBeGreaterThan(0)
    expect(screen.getByText('CPO vs max CAC')).toBeInTheDocument()
    expect(screen.getAllByText('Refund rate').length).toBeGreaterThan(0)
    expect(screen.getByText('Cash in inventory')).toBeInTheDocument()
    expect(screen.getByTestId('unit-economics-kpis').className).toMatch(/lg:grid-cols-3/)
    expect(screen.getByText(/2,604,542/)).toBeInTheDocument()
    expect(screen.getByText(/8,895,325/)).toBeInTheDocument()
    expect(screen.getByText(/976\.81/)).toBeInTheDocument()
    expect(screen.getByText(/2,492\.84/)).toBeInTheDocument()
    expect(screen.getAllByText('Pizza oven').length).toBeGreaterThan(0)
    expect(screen.getByText(/Order 20 units/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Date range' })).toBeInTheDocument()
    expect(screen.getByLabelText('Shop')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Panetti Norway' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'All Norway' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'All shops' })).toBeInTheDocument()
    expect(screen.getByText('Day by day')).toBeInTheDocument()
    expect(screen.getByText('2026-12-22')).toBeInTheDocument()
    expect(screen.getByText('2026-12-21')).toBeInTheDocument()
  })

  it('says when a selling price or cost is missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            ...payload,
            missingCostSkus: 1,
            skus: [
              {
                ...payload.skus[0],
                sellingPrice: null,
                sellingPriceMissing: true,
                landedCogs: null,
                costMissing: true,
                contribution: null,
                contributionPct: null,
                breakEvenRoas: null,
                maxCac: null,
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    )
    render(<UnitEconomicsClient email="owner@test.local" />)
    await waitFor(() => {
      expect(screen.getAllByText('missing').length).toBeGreaterThanOrEqual(2)
    })
    expect(screen.getByText(/no product cost yet/)).toBeInTheDocument()
  })
})
