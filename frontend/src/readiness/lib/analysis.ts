// IEEPA tariff classifier + phase assignment.
// Per-shipment analysis; pure functions, no React.

import type {
  AnalyzedShipment,
  Analysis,
  AnalysisBuckets,
  ClassificationNote,
  EntryRecord,
  ShipmentPhase,
} from '../types'

const INTEREST_RATE = 0.06
const EIGHTY_DAYS_MS = 80 * 24 * 60 * 60 * 1000

// Fixed-rate countries: the IEEPA line carries a set percentage of the
// primary product line value.
type FixedRateEntry = { code: string; rate: (dateISO?: string) => number }
const FIXED_RATE: Record<string, FixedRateEntry> = {
  CN: { code: '9903.01.24', rate: () => 0.20 },
  MX: { code: '9903.01.01', rate: () => 0.25 },
  CA: { code: '9903.01.10', rate: (d) => ((d ?? '') >= '2025-08-01' ? 0.35 : 0.25) },
  VN: { code: '9903.02.41', rate: () => 0.20 },
  TH: { code: '9903.02.38', rate: () => 0.19 },
  TW: { code: '9903.02.30', rate: () => 0.20 },
  MY: { code: '9903.02.35', rate: () => 0.19 },
  ID: { code: '9903.02.36', rate: () => 0.19 },
  IN: { code: '9903.01.84', rate: () => 0.50 },
  BR: { code: '9903.01.76', rate: () => 0.50 },
}

// Framework (conditional) countries: only the gap up to `ceiling`
// above the normal duty rate is refundable.
type ConditionalEntry = { code: string; ceiling: number }
const CONDITIONAL: Record<string, ConditionalEntry> = {
  IT: { code: '9903.02.20', ceiling: 0.15 },
  DE: { code: '9903.02.20', ceiling: 0.15 },
  JP: { code: '9903.02.73', ceiling: 0.15 },
  KR: { code: '9903.02.80', ceiling: 0.15 },
}

const EXEMPT_CODES = new Set([
  '9903.01.26',
  '9903.01.27',
  '9903.01.28',
  '9903.96.01',
])

export function isSection301(hts: string) { return hts.startsWith('9903.88') }
export function isSection232(hts: string) { return hts.startsWith('9903.80') }
export function isExempt(hts: string) { return EXEMPT_CODES.has(hts) }

const emptyBuckets = (): AnalysisBuckets => ({
  phase1: 0, phase2: 0, pending: 0, atRisk: 0, excluded: 0,
})

function assignPhase(entry: EntryRecord, hasExempt: boolean, hasRejection: boolean, today: Date): ShipmentPhase {
  if (hasExempt || hasRejection) return 'excluded'
  const status = (entry.liquidationStatus ?? '').toLowerCase()
  if (status.includes('finally liquidated')) {
    const lq = entry.liquidationDate ? Date.parse(entry.liquidationDate) : NaN
    const within = Number.isFinite(lq) && today.getTime() - lq <= EIGHTY_DAYS_MS
    return within ? 'phase1' : 'atRisk'
  }
  if (entry.reconciliationFlagged) return 'phase2'
  if (/(suspended|extended|review|protest)/.test(status)) return 'pending'
  return 'phase1'
}

export function classify(entry: EntryRecord, today: Date = new Date()): AnalyzedShipment {
  const productLines = entry.lines.filter((l) => !l.hts.startsWith('9903'))
  const nineLines    = entry.lines.filter((l) => l.hts.startsWith('9903'))
  const productValue = productLines.reduce((a, l) => a + l.value, 0)
  const productDuty  = productLines.reduce((a, l) => a + l.duty, 0)

  const country = entry.country ?? ''
  const fx = FIXED_RATE[country]
  const cd = CONDITIONAL[country]
  const has = (code: string) => nineLines.some((l) => l.hts === code)
  const hasExempt = nineLines.some((l) => isExempt(l.hts))

  const expectedIeepaCode = fx ? fx.code : cd ? cd.code : null

  const rejections: ClassificationNote[] = []
  const badValue = nineLines.find((l) => l.value > 0)
  if (badValue) {
    rejections.push({
      code: 'VALUE_ON_9903',
      reason: `The ${badValue.hts} line has a nonzero value. CBP calculates that from the primary product line — the filing gets rejected until it's corrected.`,
    })
  }
  if (entry.entryType === '23') {
    rejections.push({
      code: 'TEMPORARY_IMPORT',
      reason: 'Temporary import (entry type 23) — not eligible for this refund program.',
    })
  }

  const exclusions: ClassificationNote[] = []
  if (hasExempt) {
    exclusions.push({
      code: 'EXEMPT_TARIFF',
      reason: 'This shipment carries an exempt tariff line — no refundable amount to claim.',
    })
  }

  let refundable = 0
  if (!hasExempt && rejections.length === 0) {
    if (fx && has(fx.code)) {
      refundable = productValue * fx.rate(entry.entrySummaryDate)
    } else if (cd && has(cd.code)) {
      for (const l of productLines) {
        const gap = Math.max(0, cd.ceiling - l.rate)
        refundable += gap * l.value
      }
    }
  }

  const phase = assignPhase(entry, hasExempt, rejections.length > 0, today)

  return {
    entry,
    productValue,
    productDuty,
    refundable,
    phase,
    hasExempt,
    expectedIeepaCode,
    exclusions,
    rejections,
  }
}

export function analyzeEntries(
  entries: EntryRecord[],
  today: Date = new Date(),
): Analysis {
  const shipments = entries.map((e) => classify(e, today))

  const buckets = emptyBuckets()
  const counts  = emptyBuckets()
  for (const s of shipments) {
    buckets[s.phase] += s.refundable
    counts[s.phase]  += 1
  }
  const collectible = buckets.phase1 + buckets.phase2 + buckets.pending
  const interest = collectible * INTEREST_RATE

  return { shipments, buckets, counts, collectible, interest }
}
