import { afterEach, expect, it, vi } from 'vitest'

vi.mock('@/lib/warehouse/process-report-mail', () => ({
  processReportMail: vi.fn(),
}))

const { GET } = await import('./route')
const { processReportMail } = await import('@/lib/warehouse/process-report-mail')

const call = (auth?: string) =>
  GET(new Request('http://localhost/api/cron/report-tracking-email', auth ? { headers: { authorization: auth } } : {}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it('logs how many jobs were processed, sent and skipped', async () => {
  vi.stubEnv('CRON_SECRET', 'c')
  vi.mocked(processReportMail).mockResolvedValue({
    processed: 3,
    sent: 1,
    skipped: [{ reason: 'already-sent', count: 2 }],
  })
  const info = vi.spyOn(console, 'info').mockImplementation(() => {})
  try {
    const res = await call('Bearer c')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      processed: 3,
      sent: 1,
      skipped: [{ reason: 'already-sent', count: 2 }],
    })
    const line = info.mock.calls.map(c => String(c[0])).join('\n')
    expect(line).toContain('"event":"report-tracking-email"')
    expect(line).toContain('"processed":3')
    expect(line).toContain('"sent":1')
    expect(line).toContain('already-sent')
    expect(line).not.toMatch(/@/)
  } finally {
    info.mockRestore()
  }
})

it('does not run or log without the cron secret', async () => {
  vi.stubEnv('CRON_SECRET', 'c')
  const info = vi.spyOn(console, 'info').mockImplementation(() => {})
  try {
    expect((await call('Bearer wrong')).status).toBe(401)
    expect((await call()).status).toBe(401)
    expect(processReportMail).not.toHaveBeenCalled()
    expect(info).not.toHaveBeenCalled()
  } finally {
    info.mockRestore()
  }
})
