import { processReportMail } from '@/lib/warehouse/process-report-mail'

export const maxDuration = 120

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== 'Bearer ' + secret)
    return Response.json({ error: 'Not allowed' }, { status: 401 })
  const summary = await processReportMail(Date.now() + 100_000)
  // One line per run. Skip reasons have already had customer addresses removed.
  console.info(JSON.stringify({
    event: 'report-tracking-email',
    processed: summary.processed,
    sent: summary.sent,
    skipped: summary.skipped,
  }))
  return Response.json(summary)
}
