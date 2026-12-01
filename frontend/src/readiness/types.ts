// Client-readiness types.
//
// The upload-first flow derives most facts from the entry file and asks
// the user only what the data cannot answer. ReadinessProfile is the
// pipeline contract — its shape is unchanged from the questionnaire era,
// but the way it's populated is now mostly derived, minimally asked.

// -----------------------------------------------------------------
// Raw entry data (what we parse from an ES-003 export)
// -----------------------------------------------------------------

export interface LineRecord {
  lineNumber?: number
  hts: string
  country?: string
  value: number   // Line Goods Value Amount
  rate: number    // Line Tariff Duty Rate
  duty: number    // Line Tariff Duty Amount
}

export interface EntryRecord {
  entryNumber: string
  entryType?: string
  reconciliationFlagged?: boolean
  entrySummaryDate?: string
  liquidationDate?: string
  liquidationStatus?: string
  country?: string
  lines: LineRecord[]
}

// -----------------------------------------------------------------
// Derived (descriptive) facts — the "what we found" panel
// -----------------------------------------------------------------

export interface BrokerFinding {
  filerCode: string
  entryCount: number
}

export interface DerivedFacts {
  shipmentCount: number
  brokers: BrokerFinding[]
  dateRange: { start: string; end: string } | null
  reconFlagged: string[]
  entryTypesPresent: string[]
  distinctHtsCount: number
  linesRead: number
}

// -----------------------------------------------------------------
// Analysis (per-shipment classification + totals)
// -----------------------------------------------------------------

export type ShipmentPhase =
  | 'phase1'    // collectible now (unliquidated or recently liquidated)
  | 'phase2'    // needs true-up first (reconciliation-flagged)
  | 'pending'   // pays later (suspended/extended/review)
  | 'atRisk'    // finally liquidated, past the window
  | 'excluded'  // excluded by an exempt tariff line or rejection

export interface ClassificationNote {
  code: string
  reason: string
}

export interface AnalyzedShipment {
  entry: EntryRecord
  productValue: number
  productDuty: number
  refundable: number
  phase: ShipmentPhase
  hasExempt: boolean
  expectedIeepaCode: string | null
  exclusions: ClassificationNote[]  // exempt tariff line, etc.
  rejections: ClassificationNote[]  // CBP will reject (entry type 23, value>0 on 9903)
}

export interface AnalysisBuckets {
  phase1: number
  phase2: number
  pending: number
  atRisk: number
  excluded: number
}

export interface Analysis {
  shipments: AnalyzedShipment[]
  buckets: AnalysisBuckets
  counts: AnalysisBuckets
  collectible: number
  interest: number
}

// -----------------------------------------------------------------
// User inputs after the number is shown
// -----------------------------------------------------------------

export type OnHoldReason =
  | 'PENDING_PSC'
  | 'OPEN_PROTEST'
  | 'DRAWBACK_FILED'
  | 'DRAWBACK_PLANNED'

export interface OnHoldSelection {
  entryNumber: string
  reason: OnHoldReason
}

export type SubmitMethod = 'self' | 'broker' | 'mixed'

export interface AnalysisSettings {
  submitMethod: SubmitMethod
  achRefundEnrolled?: boolean
  offsetAmount?: number
}

// -----------------------------------------------------------------
// Legacy answer shapes (kept only so ReadinessProfile.answers stays
// backwards compatible with the pipeline)
// -----------------------------------------------------------------

export type QuestionId =
  | 'q1' | 'q2' | 'q3' | 'q4' | 'q5' | 'q6' | 'q7' | 'q8' | 'q9'

export type YesNoUnsure = 'yes' | 'no' | 'unsure'

export type Q1Answer = YesNoUnsure
export type Q2Answer =
  | 'active_know_tao'
  | 'active_unknown_tao'
  | 'lapsed'
  | 'no_account'
export interface Q3Answer { value: YesNoUnsure; entries?: string[] }
export interface Q4Answer { value: YesNoUnsure; entries?: string[] }
export interface Q5Answer { value: YesNoUnsure; amount?: number }
export interface Q6Answer {
  value: YesNoUnsure
  status?: 'already_filed' | 'planning'
  entries?: string[]
}
export interface Q7Answer {
  value: YesNoUnsure
  trueUpFiled?: 'not_filed' | 'filed'
  deadlineWithin30Days?: boolean
  entries?: string[]
}
export type Q8Answer = Array<{ name: string; filerCode?: string }>
export type Q9Answer = 'self' | 'broker' | 'mixed' | 'unsure'

export type AnswerValue =
  | Q1Answer
  | Q2Answer
  | Q3Answer
  | Q4Answer
  | Q5Answer
  | Q6Answer
  | Q7Answer
  | Q8Answer
  | Q9Answer

// -----------------------------------------------------------------
// Profile — pipeline contract (unchanged shape)
// -----------------------------------------------------------------

export type BlockerCode = 'NO_ACH' | 'NO_ACE_ACCOUNT' | 'ACCOUNT_LAPSED'
export type ExcludeReason =
  | 'PENDING_PSC'
  | 'OPEN_PROTEST'
  | 'DRAWBACK_FILED'
  | 'RECON_ALREADY_FILED'

export interface Blocker {
  code: BlockerCode
  severity: 'blocking' | 'warning'
  message: string
  remediation: { text: string; url?: string; email?: string }
}

export interface ExcludedEntry {
  entryNumber: string
  reason: ExcludeReason
}

export interface ManualReviewItem {
  questionId: string
  note: string
}

export interface PipelineFlags {
  phase2Eligible: boolean
  reconUrgent: boolean
  chunkStrategy: 'by_count' | 'by_filer_code'
  expectOffset: boolean
  offsetAmount?: number
  drawbackSequencing: boolean
}

export interface ReadinessProfile {
  clientId: string
  completedAt: string
  answers: Record<QuestionId, AnswerValue>
  blockers: Blocker[]
  excludeEntries: ExcludedEntry[]
  manualReview: ManualReviewItem[]
  pipelineFlags: PipelineFlags
  declaredBrokers: Array<{ name: string; filerCode?: string }>
  readinessScore: number
}
