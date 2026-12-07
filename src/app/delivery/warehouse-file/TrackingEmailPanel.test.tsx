// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { TrackingEmailPanel } from './TrackingEmailPanel'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('previews the matched recipient before sending and requires a fresh preview after an edit', async () => {
  const api = vi.fn(async (_path: string, init: RequestInit) => {
    const input = JSON.parse(String(init.body))
    return Response.json(input.action === 'preview'
      ? { status: 'preview', to: 'anna@example.test', subject: 'Sporing', html: '<p>Preview</p>' }
      : { status: 'sent' })
  })
  vi.stubGlobal('fetch', api)
  render(<TrackingEmailPanel sample="<p>Sample</p>" />)
  fireEvent.change(screen.getByLabelText('Webshop order number'), { target: { value: '123' } })
  expect(screen.queryByRole('combobox', { name: 'Carrier' })).toBeNull()
  expect(screen.getByText('Bring', { exact: true })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Webshop domain'), { target: { value: 'Mazzetti.no' } })
  expect(screen.getByText('DHL', { exact: true })).toBeTruthy()
  const reference = screen.getByLabelText('S3PL order reference')
  fireEvent.change(reference, { target: { value: 'LEDTEK-EXAMPLE' } })
  fireEvent.click(screen.getByRole('button', { name: 'Preview customer email' }))
  await screen.findByText('To: anna@example.test')
  fireEvent.change(reference, { target: { value: 'LEDTEK-NEW' } })
  expect(screen.queryByText('To: anna@example.test')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Preview customer email' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Send tracking email' }))
  await screen.findByText('Tracking email sent.')
  expect(JSON.parse(String(api.mock.calls[2][1].body))).toMatchObject({
    action: 'send', recipient: 'anna@example.test', shop: 'Mazzetti.no', reference: 'LEDTEK-NEW',
  })
})
