// Assemble a ReadinessProfile from analysis outputs. Pipeline shape
// unchanged — the answers field is synthesized from derived + settings +
// on-hold selections.

import type {
  AnalysisSettings,
  AnswerValue,
  Analysis,
  Blocker,
  DerivedFacts,
  EntryRecord,
  ManualReviewItem,
  OnHoldSelection,
  PipelineFlags,
  Q1Answer,
  Q3Answer,
  Q4Answer,
  Q5Answer,
  Q6Answer,
  Q7Answer,
  Q8Answer,
  Q9Answer,
  QuestionId,
  ReadinessProfile,
} from '../types'
import { buildOnHold } from './onHold'
import { chunkStrategyFor } from './chunking'
import { scoreReadiness } from './scoring'

const ACH_GUIDE_URL = 'https://www.cbp.gov/trade/automated/ace-refund-ach'

export interface AssembleInput {
  clientId: string
  entries: EntryRecord[]
  derived: DerivedFacts
  analysis: Analysis
  onHold: OnHoldSelection[]
  settings: AnalysisSettings
  completedAt?: string
}

function synthesizeAnswers(input: AssembleInput): Record<QuestionId, AnswerValue> {
  const { derived, onHold, settings } = input

  const q1: Q1Answer =
    settings.achRefundEnrolled === true ? 'yes'
    : settings.achRefundEnrolled === false ? 'no'
    : 'unsure'

  const q2: 'active_know_tao' = 'active_know_tao'

  const q3Entries = onHold.filter((s) => s.reason === 'PENDING_PSC').map((s) => s.entryNumber)
  const q3: Q3Answer = q3Entries.length > 0 ? { value: 'yes', entries: q3Entries } : { value: 'no' }

  const q4Entries = onHold.filter((s) => s.reason === 'OPEN_PROTEST').map((s) => s.entryNumber)
  const q4: Q4Answer = q4Entries.length > 0 ? { value: 'yes', entries: q4Entries } : { value: 'no' }

  const q5: Q5Answer =
    typeof settings.offsetAmount === 'number' && settings.offsetAmount > 0
      ? { value: 'yes', amount: settings.offsetAmount }
      : { value: 'no' }

  const drawbackFiled = onHold.filter((s) => s.reason === 'DRAWBACK_FILED').map((s) => s.entryNumber)
  const drawbackPlanned = onHold.filter((s) => s.reason === 'DRAWBACK_PLANNED').map((s) => s.entryNumber)
  let q6: Q6Answer
  if (drawbackFiled.length > 0) q6 = { value: 'yes', status: 'already_filed', entries: drawbackFiled }
  else if (drawbackPlanned.length > 0) q6 = { value: 'yes', status: 'planning', entries: drawbackPlanned }
  else q6 = { value: 'no' }

  const q7: Q7Answer = derived.reconFlagged.length > 0
    ? { value: 'yes', trueUpFiled: 'not_filed', deadlineWithin30Days: false }
    : { value: 'no' }

  const q8: Q8Answer = derived.brokers.map((b) => ({
    name: `Filer ${b.filerCode}`,
    filerCode: b.filerCode,
  }))

  const q9: Q9Answer = settings.submitMethod

  return { q1, q2, q3, q4, q5, q6, q7, q8, q9 }
}

export function computeBlockers(settings: AnalysisSettings): Blocker[] {
  const out: Blocker[] = []
  if (settings.achRefundEnrolled === false) {
    out.push({
      code: 'NO_ACH',
      severity: 'warning',
      message: 'Refund ACH is not enrolled. CBP will approve the claim and hold the money until you enroll.',
      remediation: {
        text: 'Enroll for ACH refunds through the ACE Portal (separate from the ACH you use to pay CBP).',
        url: ACH_GUIDE_URL,
      },
    })
  }
  return out
}

function computeManualReview(input: AssembleInput): ManualReviewItem[] {
  const out: ManualReviewItem[] = []
  const { derived, settings, onHold } = input
  if (derived.reconFlagged.length > 0) {
    out.push({
      questionId: 'q7',
      note: `${derived.reconFlagged.length} shipment(s) flagged for reconciliation. Confirm true-up status before filing.`,
    })
  }
  if (settings.achRefundEnrolled === undefined) {
    out.push({
      questionId: 'q1',
      note: 'Refund ACH enrollment not confirmed. Verify before we file, or refunds may sit at CBP.',
    })
  }
  if (onHold.some((s) => s.reason === 'DRAWBACK_PLANNED')) {
    out.push({
      questionId: 'q6',
      note: 'Planned drawback on some shipments; refund filing must go first. Sequencing flag raised.',
    })
  }
  return out
}

export function assembleProfile(input: AssembleInput): ReadinessProfile {
  const { clientId, derived, analysis, onHold, settings } = input
  const completedAt = input.completedAt ?? new Date().toISOString()

  const { excludeEntries, drawbackSequencing } = buildOnHold(onHold)

  // Analysis-side exclusions (rejected + exempt shipments).
  const analysisExclusions = analysis.shipments
    .filter((s) => s.phase === 'excluded')
    .map((s) => ({
      entryNumber: s.entry.entryNumber,
      reason: (s.rejections[0]?.code === 'TEMPORARY_IMPORT' ? 'OPEN_PROTEST' : 'PENDING_PSC') as
        | 'PENDING_PSC' | 'OPEN_PROTEST',
    }))

  const blockers = computeBlockers(settings)
  const manualReview = computeManualReview(input)

  const pipelineFlags: PipelineFlags = {
    phase2Eligible: derived.reconFlagged.length > 0,
    reconUrgent: false,
    chunkStrategy: chunkStrategyFor(settings.submitMethod),
    expectOffset: typeof settings.offsetAmount === 'number' && settings.offsetAmount > 0,
    offsetAmount: typeof settings.offsetAmount === 'number' && settings.offsetAmount > 0
      ? settings.offsetAmount
      : undefined,
    drawbackSequencing,
  }

  const combinedExclusions = [...excludeEntries, ...analysisExclusions]
  const readinessScore = scoreReadiness({
    blockers,
    excludeEntries: combinedExclusions,
    manualReview,
  })

  return {
    clientId,
    completedAt,
    answers: synthesizeAnswers(input),
    blockers,
    excludeEntries: combinedExclusions,
    manualReview,
    pipelineFlags,
    declaredBrokers: derived.brokers.map((b) => ({
      name: `Filer ${b.filerCode}`,
      filerCode: b.filerCode,
    })),
    readinessScore,
  }
}

export function serializeProfile(p: ReadinessProfile): string {
  return JSON.stringify(p, null, 2)
}

export function deserializeProfile(json: string): ReadinessProfile {
  return JSON.parse(json) as ReadinessProfile
}
