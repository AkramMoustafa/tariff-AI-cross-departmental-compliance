// Readiness score, 0..100. A shape indicator, not a probability.

import type {
  Blocker,
  ExcludedEntry,
  ManualReviewItem,
} from '../types'

interface Input {
  blockers: Blocker[]
  excludeEntries: ExcludedEntry[]
  manualReview: ManualReviewItem[]
}

const BLOCKER_PENALTY = 25
const WARNING_PENALTY = 10
const MANUAL_REVIEW_PENALTY = 5
const EXCLUSION_PENALTY = 2

export function scoreReadiness({
  blockers,
  excludeEntries,
  manualReview,
}: Input): number {
  let score = 100
  for (const b of blockers) {
    score -= b.severity === 'blocking' ? BLOCKER_PENALTY : WARNING_PENALTY
  }
  score -= MANUAL_REVIEW_PENALTY * manualReview.length
  score -= EXCLUSION_PENALTY * excludeEntries.length
  if (score < 0) score = 0
  if (score > 100) score = 100
  return Math.round(score)
}
