import { processReportMail } from '@/lib/warehouse/process-report-mail'

export const maxDuration = 120

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== 'Bearer ' + secret)
    return Response.json({ error: 'Not allowed' }, { status: 401 })
  return Response.json(await processReportMail(Date.now() + 100_000))
}
