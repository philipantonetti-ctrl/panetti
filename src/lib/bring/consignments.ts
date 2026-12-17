import { fetchTracking, type BringCredentials } from './client'

export type ResolvedConsignment = {
  consignmentId: string
  /** Every package in this consignment. One Shipment row will be written per entry. */
  packageNumbers: string[]
  /** Lower-cased. Null when Bring holds no email for the parcel. */
  recipientEmail: string | null
  recipientName: string | null
  /** ISO-2, upper case, off the first package that carries an address. */
  destinationCountry: string | null
  /** The first package's weight. Two boxes report separately; the first is enough to tell a chair from a whisk. */
  weightKg: number | null
  /**
   * The earliest event across every package, whatever its status. That is the
   * moment the label existed, and an order placed after it cannot be the one
   * the label is for - the upper bound match.ts uses.
   */
  bookedAt: Date | null
}

/**
 * A number from the file that Bring gave us nothing usable for.
 *
 * The reason travels WITH the number because these three failures need three
 * different responses and are indistinguishable once flattened to a count: a
 * number Bring does not know is a conversation with the warehouse, a Bring
 * error is a shrug, and a run that expired is a capacity problem on our side.
 * The 2026-08-18 file lost three parcels to this - see the docstring on
 * `unresolved` in import.ts.
 */
export type UnresolvedNumber = {
  number: string
  /** Written for the delivery page, so it can be shown to a person unedited. */
  reason: string
}

export type ResolveResult = {
  consignments: ResolvedConsignment[]
  /** Input numbers Bring returned nothing for, or that failed. Reported, never guessed. */
  unresolved: UnresolvedNumber[]
}

const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : null

/**
 * How many Bring lookups may be in flight at once.
 *
 * One number per HTTP request stays mandatory - see resolveConsignments.
 * The requests do not depend on each other until a response names its
 * consignment, so waiting for each reply before starting the next is pure
 * delay. A day's file is a few dozen lookups, and each one may take the full
 * request budget (30s). Done strictly in series, that is what ran the
 * 14 Dec 2026 import into the 60s platform kill before any tracking-email
 * job existed.
 */
export const LOOKUP_CONCURRENCY = 8

const OUT_OF_TIME = 'Ran out of time before Bring could be asked about this number'

/**
 * Turn the numbers found in a warehouse file into consignments.
 *
 * ONE NUMBER PER REQUEST. Bring answers about a single `q` however many are
 * sent - measured against the live API on 2026-08-12: ten in returned one
 * consignment, two in returned none, one in returned the right parcel 27 times
 * out of 27. Putting several numbers on one request would look like it worked
 * and silently lose parcels. The lookups run together instead, LOOKUP_CONCURRENCY
 * at a time, still one `q` each.
 *
 * A file lists both the package number and the shipment reference for the same
 * parcel, and a two-parcel order lists three numbers for one consignment. Since
 * a response names its consignment AND all of its packages, everything it
 * accounted for is struck off before another lookup is started. Measured by
 * running the committed parser over the real 2026-08-11 file, that is what takes
 * its 61 distinct long numbers - 27 seventeen-digit shipment references plus 34
 * eighteen-digit package numbers - down to 27 lookups. Numbers already in flight
 * when the response arrives are not cancelled; a second answer for the same
 * consignment is kept once.
 */
export async function resolveConsignments(
  creds: BringCredentials,
  numbers: string[],
  opts: { deadline?: number } = {},
): Promise<ResolveResult> {
  const consignments: ResolvedConsignment[] = []
  const unresolved: UnresolvedNumber[] = []
  const accounted = new Set<string>()
  /** Where each consignment sits in `consignments`, so a second answer updates order only. */
  const consignmentAt = new Map<string, number>()
  /** File index of the earliest number that produced each consignment. */
  const consignmentOrder: number[] = []
  const firstIndex = new Map<string, number>()
  numbers.forEach((n, i) => {
    if (!firstIndex.has(n)) firstIndex.set(n, i)
  })

  let cursor = 0
  let stopped = false

  const noteUnresolved = (number: string, reason: string) => {
    if (accounted.has(number)) return
    if (unresolved.some((u) => u.number === number)) return
    unresolved.push({ number, reason })
  }

  const takeNext = (): { number: string; index: number } | null => {
    while (cursor < numbers.length) {
      const index = cursor
      const number = numbers[cursor++]
      if (!accounted.has(number)) return { number, index }
    }
    return null
  }

  const adopt = (number: string, index: number, raw: unknown[]) => {
    const first = raw[0] as
      | { consignmentId?: unknown; recipientName?: unknown; packageSet?: unknown }
      | undefined
    const consignmentId = str(first?.consignmentId)
    const packages = Array.isArray(first?.packageSet) ? first.packageSet : []
    const packageNumbers: string[] = []
    let recipientEmail: string | null = null
    let destinationCountry: string | null = null
    let weightKg: number | null = null
    let bookedAt: Date | null = null

    for (const pkg of packages) {
      const p = pkg as {
        packageNumber?: unknown
        recipientEmailAddress?: unknown
        weightInKgs?: unknown
        recipientAddress?: { countryCode?: unknown }
        eventSet?: unknown
      }
      const n = str(p?.packageNumber)
      if (n) packageNumbers.push(n)
      if (!recipientEmail) {
        const e = str(p?.recipientEmailAddress)
        if (e) recipientEmail = e.toLowerCase()
      }
      if (!destinationCountry) {
        const c = str(p?.recipientAddress?.countryCode)
        if (c) destinationCountry = c.toUpperCase()
      }
      if (weightKg === null && typeof p?.weightInKgs === 'number' && Number.isFinite(p.weightInKgs)) {
        weightKg = p.weightInKgs
      }
      for (const ev of Array.isArray(p?.eventSet) ? p.eventSet : []) {
        const iso = str((ev as { dateIso?: unknown })?.dateIso)
        if (!iso) continue
        const when = new Date(iso)
        if (Number.isNaN(when.getTime())) continue
        if (!bookedAt || when < bookedAt) bookedAt = when
      }
    }

    if (!consignmentId || packageNumbers.length === 0) {
      // Bring answered, and had nothing. Either the warehouse booked this
      // parcel with another carrier, or the number is not a parcel number at
      // all - parse.ts takes every run of 15+ digits it finds, so an invoice
      // or customer number in the file reaches this exact line. Both are the
      // warehouse's to answer, which is why the number is kept.
      noteUnresolved(number, 'Bring has no parcel with this number')
      return
    }

    accounted.add(number)
    accounted.add(consignmentId)
    for (const n of packageNumbers) accounted.add(n)
    for (let i = unresolved.length - 1; i >= 0; i--) {
      if (accounted.has(unresolved[i].number)) unresolved.splice(i, 1)
    }

    const existing = consignmentAt.get(consignmentId)
    if (existing !== undefined) {
      if (index < consignmentOrder[existing]) consignmentOrder[existing] = index
      return
    }
    consignmentAt.set(consignmentId, consignments.length)
    consignmentOrder.push(index)
    consignments.push({
      consignmentId,
      packageNumbers,
      recipientEmail,
      recipientName: str(first?.recipientName),
      destinationCountry,
      weightKg,
      bookedAt,
    })
  }

  const worker = async () => {
    for (;;) {
      if (stopped) return
      // Checked before the request, not after: starting a lookup we have no time
      // to finish spends the budget for nothing. Same rule as sync.ts:120.
      if (opts.deadline !== undefined && Date.now() >= opts.deadline) {
        stopped = true
        return
      }
      const next = takeNext()
      if (!next) return
      if (stopped || (opts.deadline !== undefined && Date.now() >= opts.deadline)) {
        stopped = true
        // Says nothing about the parcel, which is almost certainly fine - only
        // that this run stopped before reaching it. Sending someone to ask the
        // warehouse about a number nobody ever looked up wastes their morning.
        noteUnresolved(next.number, OUT_OF_TIME)
        return
      }

      let raw: unknown[]
      try {
        raw = await fetchTracking(creds, [next.number], { deadline: opts.deadline })
      } catch (e) {
        // One dead lookup must not stop the file. The number is reported so a
        // half-read import is visible rather than silently short. Bring's own
        // words are carried through - client.ts has already truncated the body,
        // so a gateway's HTML error page cannot arrive here whole.
        noteUnresolved(
          next.number,
          e instanceof Error ? e.message : 'Bring could not be asked about this number',
        )
        continue
      }
      adopt(next.number, next.index, raw)
    }
  }

  const workers = Math.min(LOOKUP_CONCURRENCY, numbers.length)
  if (workers > 0) await Promise.all(Array.from({ length: workers }, () => worker()))

  // Numbers no worker started. In-flight lookups have already finished: this
  // runs only after every worker returns, so a sibling answer can still have
  // accounted for one of them and noteUnresolved will leave it alone.
  for (let i = cursor; i < numbers.length; i++) noteUnresolved(numbers[i], OUT_OF_TIME)

  const ordered = consignments.map((c, i) => ({ c, at: consignmentOrder[i] }))
  ordered.sort((a, b) => a.at - b.at)
  unresolved.sort((a, b) => (firstIndex.get(a.number) ?? 0) - (firstIndex.get(b.number) ?? 0))
  return { consignments: ordered.map((o) => o.c), unresolved }
}
