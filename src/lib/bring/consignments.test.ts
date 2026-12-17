import { describe, expect, it, vi, beforeEach } from 'vitest'

const fetchTracking = vi.fn()
vi.mock('./client', () => ({ fetchTracking: (...a: unknown[]) => fetchTracking(...a) }))

const { resolveConsignments, LOOKUP_CONCURRENCY } = await import('./consignments')

const CREDS = { uid: 'a@b.test', key: 'k', clientUrl: 'https://example.test/' }

/** Shaped like Bring's real reply - see src/lib/bring/__fixtures__/. */
const reply = (
  consignmentId: string,
  packages: { packageNumber: string; recipientEmailAddress?: string }[],
  recipientName = 'Test Person',
) => ({ consignmentId, recipientName, packageSet: packages })

beforeEach(() => {
  // mockReset() returns the mock. An expression-bodied hook would hand that
  // function back to Vitest, which then calls it again as this test's cleanup.
  fetchTracking.mockReset()
})

describe('resolveConsignments', () => {
  it('asks for exactly one number per request - Bring answers about only one', async () => {
    fetchTracking.mockResolvedValue([])
    await resolveConsignments(CREDS, ['111111111111111', '222222222222222'])
    expect(fetchTracking).toHaveBeenCalledTimes(2)
    for (const call of fetchTracking.mock.calls) expect(call[1]).toHaveLength(1)
  })

  it('reads the recipient email off the first package', async () => {
    fetchTracking.mockResolvedValue([
      reply('73325383667032998', [
        { packageNumber: '373325386490923366', recipientEmailAddress: 'Buyer@Example.TEST' },
      ]),
    ])
    const { consignments } = await resolveConsignments(CREDS, ['373325386490923366'])
    expect(consignments).toEqual([
      {
        consignmentId: '73325383667032998',
        packageNumbers: ['373325386490923366'],
        recipientEmail: 'buyer@example.test',
        recipientName: 'Test Person',
        destinationCountry: null,
        weightKg: null,
        bookedAt: null,
      },
    ])
  })

  it('keeps one consignment when concurrent lookups return the same parcel', async () => {
    // One consignment, two packages. The file lists both, plus the shipment ref.
    // Those three are started together; each request still carries one number,
    // and the three answers collapse to the one consignment.
    fetchTracking.mockResolvedValue([
      reply('73325383667043604', [
        { packageNumber: '373325386490957422', recipientEmailAddress: 'x@example.test' },
        { packageNumber: '373325386490957439' },
      ]),
    ])
    const { consignments, unresolved } = await resolveConsignments(CREDS, [
      '373325386490957422',
      '373325386490957439',
      '73325383667043604',
    ])
    expect(fetchTracking.mock.calls.length).toBeGreaterThan(1)
    for (const call of fetchTracking.mock.calls) expect(call[1]).toHaveLength(1)
    expect(consignments).toHaveLength(1)
    expect(consignments[0].packageNumbers).toEqual([
      '373325386490957422',
      '373325386490957439',
    ])
    expect(unresolved).toEqual([])
  })

  it('does not ask about a number an earlier response already accounted for', async () => {
    const first = '373325386490957422'
    const covered = '373325386490957439'
    const consignmentId = '73325383667043604'
    fetchTracking.mockImplementation(async (_creds: unknown, nums: string[]) => {
      if (nums[0] === first) {
        return [reply(consignmentId, [
          { packageNumber: first, recipientEmailAddress: 'x@example.test' },
          { packageNumber: covered },
        ])]
      }
      return []
    })
    const fillers = Array.from({ length: LOOKUP_CONCURRENCY - 1 }, (_, i) => String(900000000000000 + i))
    const { consignments } = await resolveConsignments(CREDS, [first, ...fillers, covered, consignmentId])
    const asked = fetchTracking.mock.calls.map(call => (call[1] as string[])[0])
    expect(asked).toContain(first)
    expect(asked).not.toContain(covered)
    expect(asked).not.toContain(consignmentId)
    expect(consignments).toHaveLength(1)
    for (const call of fetchTracking.mock.calls) expect(call[1]).toHaveLength(1)
  })

  it('looks up independent numbers concurrently', async () => {
    let inFlight = 0
    let maxInFlight = 0
    let release: () => void = () => {}
    const gate = new Promise<void>(resolve => { release = resolve })
    fetchTracking.mockImplementation(async () => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await gate
      inFlight--
      return []
    })
    const numbers = Array.from({ length: LOOKUP_CONCURRENCY }, (_, i) => String(800000000000000 + i))
    const pending = resolveConsignments(CREDS, numbers)
    try {
      await vi.waitFor(() => expect(maxInFlight).toBe(LOOKUP_CONCURRENCY))
    } finally {
      release()
    }
    const { unresolved } = await pending
    expect(unresolved).toHaveLength(LOOKUP_CONCURRENCY)
    expect(fetchTracking).toHaveBeenCalledTimes(LOOKUP_CONCURRENCY)
    for (const call of fetchTracking.mock.calls) expect(call[1]).toHaveLength(1)
  })

  it('returns consignments in file order when a later lookup finishes first', async () => {
    fetchTracking.mockImplementation((_creds: unknown, nums: string[]) => {
      const number = nums[0]
      const body = [reply(number === '111111111111111' ? 'FIRST' : 'SECOND', [
        { packageNumber: number, recipientEmailAddress: 'x@example.test' },
      ])]
      return number === '222222222222222'
        ? Promise.resolve(body)
        : new Promise(resolve => setTimeout(() => resolve(body), 40))
    })
    const { consignments } = await resolveConsignments(CREDS, ['111111111111111', '222222222222222'])
    expect(consignments.map(c => c.consignmentId)).toEqual(['FIRST', 'SECOND'])
  })

  // The three ways a number can fail to resolve each get their OWN words. A
  // bare list of numbers was indistinguishable between them, and the operator
  // reading the delivery page is exactly the person who has to tell "the
  // warehouse put a number in the file that is not a Bring parcel" apart from
  // "Bring was down for a moment" - one needs a conversation with the
  // warehouse, the other needs nothing at all.
  it('reports a number Bring knows nothing about instead of inventing one', async () => {
    fetchTracking.mockResolvedValue([])
    const { consignments, unresolved } = await resolveConsignments(CREDS, ['999999999999999'])
    expect(consignments).toEqual([])
    expect(unresolved).toEqual([
      { number: '999999999999999', reason: 'Bring has no parcel with this number' },
    ])
  })

  it('keeps going when one lookup throws, and says Bring is what failed', async () => {
    fetchTracking
      .mockRejectedValueOnce(new Error('Bring responded 503: nope'))
      .mockResolvedValueOnce([
        reply('73325383667032998', [
          { packageNumber: '373325386490923366', recipientEmailAddress: 'x@example.test' },
        ]),
      ])
    const { consignments, unresolved } = await resolveConsignments(CREDS, [
      '111111111111111',
      '373325386490923366',
    ])
    expect(unresolved).toHaveLength(1)
    expect(unresolved[0].number).toBe('111111111111111')
    expect(unresolved[0].reason).toMatch(/Bring responded 503/)
    expect(consignments).toHaveLength(1)
  })

  it('stops starting new lookups once the deadline has passed, and says so', async () => {
    fetchTracking.mockResolvedValue([])
    const { unresolved } = await resolveConsignments(
      CREDS,
      ['111111111111111', '222222222222222'],
      { deadline: Date.now() - 1 },
    )
    expect(fetchTracking).not.toHaveBeenCalled()
    expect(unresolved).toHaveLength(2)
    // Distinct from "Bring has no parcel": this file was cut short, and the
    // parcel is fine. Reading the first message here would send someone to ask
    // the warehouse about a number that was never even looked up.
    for (const u of unresolved) expect(u.reason).toMatch(/ran out of time/i)
  })

  it('records a consignment with no email so the caller can say why it did not link', async () => {
    fetchTracking.mockResolvedValue([
      reply('73325383667032998', [{ packageNumber: '373325386490923366' }]),
    ])
    const { consignments } = await resolveConsignments(CREDS, ['373325386490923366'])
    expect(consignments[0].recipientEmail).toBeNull()
  })

  it('reads the destination country, the weight and the earliest event as the booking time', async () => {
    fetchTracking.mockResolvedValue([
      {
        consignmentId: '73325383681096808',
        recipientName: 'Test Person',
        packageSet: [
          {
            packageNumber: '473325380023135087',
            recipientEmailAddress: 'buyer@example.test',
            weightInKgs: 16,
            recipientAddress: { countryCode: 'dk', city: 'Rønne' },
            eventSet: [
              { status: 'IN_TRANSIT', dateIso: '2026-09-08T06:00:00+02:00' },
              { status: 'PRE_NOTIFIED', dateIso: '2026-09-07T10:17:14+02:00' },
            ],
          },
          {
            packageNumber: '473325380023135094',
            weightInKgs: 0.7,
            eventSet: [{ status: 'PRE_NOTIFIED', dateIso: '2026-09-07T10:17:05+02:00' }],
          },
        ],
      },
    ])
    const { consignments } = await resolveConsignments(CREDS, ['473325380023135087'])
    expect(consignments[0]).toMatchObject({
      destinationCountry: 'DK',
      weightKg: 16,
      bookedAt: new Date('2026-09-07T08:17:05.000Z'),
    })
  })

  it('leaves country, weight and booking time null when Bring gives none', async () => {
    fetchTracking.mockResolvedValue([reply('7332538366', [{ packageNumber: '373325386490923366' }])])
    const { consignments } = await resolveConsignments(CREDS, ['373325386490923366'])
    expect(consignments[0]).toMatchObject({ destinationCountry: null, weightKg: null, bookedAt: null })
  })
})
