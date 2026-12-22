import { db } from '../db'

/** Nordic VAT defaults the unit-economics page starts from. */
export const DEFAULT_VAT_RATES: Record<string, number> = {
  NO: 25,
  SE: 25,
  DK: 25,
  FI: 25.5,
  DE: 19,
}

export const UNIT_ECONOMICS_DEFAULTS = {
  targetContributionMargin: 0.3,
  refundRateAssumption: 0.05,
  vatRates: DEFAULT_VAT_RATES,
}

export type UnitEconomicsSettings = {
  targetContributionMargin: number
  refundRateAssumption: number
  vatRates: Record<string, number>
}

function asVatRates(raw: unknown): Record<string, number> {
  const out = { ...DEFAULT_VAT_RATES }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [country, value] of Object.entries(raw as Record<string, unknown>)) {
    const n = typeof value === 'number' ? value : Number(value)
    if (Number.isFinite(n) && n >= 0 && n < 100) out[country.toUpperCase()] = n
  }
  return out
}

export async function getUnitEconomicsSettings(): Promise<UnitEconomicsSettings> {
  try {
    const row = await db.unitEconomicsConfig.findUnique({ where: { id: 'singleton' } })
    if (!row) return { ...UNIT_ECONOMICS_DEFAULTS, vatRates: { ...DEFAULT_VAT_RATES } }
    return {
      targetContributionMargin: row.targetContributionMargin,
      refundRateAssumption: row.refundRateAssumption,
      vatRates: asVatRates(row.vatRates),
    }
  } catch {
    return { ...UNIT_ECONOMICS_DEFAULTS, vatRates: { ...DEFAULT_VAT_RATES } }
  }
}

export async function saveUnitEconomicsSettings(
  next: Partial<UnitEconomicsSettings>,
): Promise<UnitEconomicsSettings> {
  const current = await getUnitEconomicsSettings()
  const merged: UnitEconomicsSettings = {
    targetContributionMargin: next.targetContributionMargin ?? current.targetContributionMargin,
    refundRateAssumption: next.refundRateAssumption ?? current.refundRateAssumption,
    vatRates: next.vatRates ? asVatRates({ ...current.vatRates, ...next.vatRates }) : current.vatRates,
  }

  await db.unitEconomicsConfig.upsert({
    where: { id: 'singleton' },
    create: { id: 'singleton', ...merged },
    update: merged,
  })
  return merged
}

/** VAT percent for a country, falling back to Norway's 25 when unknown. */
export function vatPercentFor(country: string | null | undefined, rates: Record<string, number>): number {
  if (!country) return rates.NO ?? DEFAULT_VAT_RATES.NO
  return rates[country.toUpperCase()] ?? DEFAULT_VAT_RATES[country.toUpperCase()] ?? rates.NO ?? 25
}
