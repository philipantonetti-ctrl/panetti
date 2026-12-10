const TIMEOUT_MS = 10_000

const ENDPOINT = 'https://api.postmarkapp.com/email'

/**
 * The warehouse's daily report arrives on the INBOUND stream of this same
 * Postmark server (see api/delivery/inbound/route.ts). Naming the outbound
 * stream explicitly keeps the two apart: Postmark rejects a transactional
 * message sent on an inbound stream, and sharing one would put password resets
 * and the delivery intake in a single volume figure.
 */
const STREAM = 'outbound'

export type SendOptions = {
  /** Who the message is from. Defaults to EMAIL_FROM - the app's own voice. */
  from?: string
  /** Postmark ReplyTo. The tracking email sets post@panetti.no so a reply reaches the shop. */
  replyTo?: string
  /** Extra RFC headers, e.g. Message-ID / In-Reply-To / References for threading. */
  headers?: Record<string, string>
  /**
   * An HTML rendering of the same message, sent alongside the text. The text
   * body is always sent: it is what every client falls back to, and what the
   * tests read the link out of.
   */
  html?: string
}

/**
 * Postmark refused the message. `errorCode` is Postmark's own number from the
 * response body (300 invalid email, 406 inactive recipient, 412 account still
 * pending approval...), null when the body carried none. It is what lets a
 * caller tell "this one address is dead" from "nothing can be sent at all".
 */
export class PostmarkError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errorCode: number | null,
  ) {
    super(message)
    this.name = 'PostmarkError'
  }
}

export type SendResult = {
  /** Postmark's own id for the delivery, for its activity log. Null if it sent none. */
  postmarkId: string | null
}

/**
 * Send one transactional email through Postmark's REST API.
 *
 * Postmark rather than a new vendor because the account already exists for the
 * warehouse intake - one bill, one dashboard, one set of credentials to keep
 * alive. Raw `fetch` rather than the Postmark SDK because this is a single POST
 * and the SDK would be a dependency earning nothing.
 *
 * THROWS on failure, like postSlack in lib/slack/notify.ts. Every caller has a
 * different idea of what a failure means - the forgot-password route swallows
 * it so the page cannot be used to discover who has an account - so this
 * reports the truth and lets them decide.
 *
 * Configuration is read at call time, not at module load: a serverless instance
 * may be reused across a redeploy that changed the variables.
 */
export async function sendEmail(
  to: string,
  subject: string,
  textBody: string,
  opts: SendOptions = {},
): Promise<SendResult> {
  const token = process.env.POSTMARK_SERVER_TOKEN
  const from = opts.from ?? process.env.EMAIL_FROM

  // Checked before the network, so a misconfigured server never opens a
  // connection to be told something it could have known locally. The variable
  // is NAMED in the message because the only person who ever reads it is
  // whoever has to go and set it.
  if (!token) throw new Error('POSTMARK_SERVER_TOKEN is not set, so no email can be sent')
  if (!from) throw new Error('EMAIL_FROM is not set, so no email can be sent')

  const headers = opts.headers
    ? Object.entries(opts.headers).map(([Name, Value]) => ({ Name, Value }))
    : undefined

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Postmark-Server-Token': token,
    },
    body: JSON.stringify({
      From: from,
      To: to,
      Subject: subject,
      TextBody: textBody,
      ...(opts.replyTo ? { ReplyTo: opts.replyTo } : {}),
      ...(opts.html ? { HtmlBody: opts.html } : {}),
      MessageStream: STREAM,
      ...(headers ? { Headers: headers } : {}),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })

  if (!res.ok) {
    // Postmark answers a JSON body with an ErrorCode and a Message that says
    // exactly what is wrong ("Sender signature not confirmed", "Bad token").
    // Carrying it into the thrown error is the difference between a diagnosable
    // failure and a bare status code.
    const text = await res.text()
    let errorCode: number | null = null
    try {
      const code = (JSON.parse(text) as { ErrorCode?: unknown }).ErrorCode
      if (typeof code === 'number') errorCode = code
    } catch {
      // Not JSON - a gateway page. The status alone has to do.
    }
    throw new PostmarkError(`Postmark responded ${res.status}: ${text.slice(0, 200)}`, res.status, errorCode)
  }

  // Best-effort: the send already succeeded, and an unparseable body must not
  // turn it into a failure the caller then retries into a duplicate email.
  const parsed = (await res.json().catch(() => null)) as { MessageID?: unknown } | null
  return { postmarkId: typeof parsed?.MessageID === 'string' ? parsed.MessageID : null }
}
