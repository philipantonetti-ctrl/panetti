// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { FINANCE_TABS, PageTabs } from './PageTabs'

vi.mock('next/navigation', () => ({
  usePathname: () => '/finance/unit-economics',
}))

describe('FINANCE_TABS', () => {
  it('puts Unit economics first, then Receivables and Payouts', () => {
    expect(FINANCE_TABS.map((t) => t.label)).toEqual(['Unit economics', 'Receivables', 'Payouts'])
    expect(FINANCE_TABS.map((t) => t.href)).toEqual([
      '/finance/unit-economics',
      '/finance/receivables',
      '/finance/payouts',
    ])
  })

  it('marks Unit economics as the current Finance tab', () => {
    render(<PageTabs tabs={FINANCE_TABS} />)
    expect(screen.getByRole('link', { name: 'Unit economics' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Receivables' })).not.toHaveAttribute('aria-current')
  })
})
