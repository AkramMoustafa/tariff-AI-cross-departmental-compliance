// Convert on-hold user selections into exclusions + downstream flags.
// This replaces the Q3/Q4/Q6 recall questions with recognition against
// the actual entry list.

import type {
  ExcludedEntry,
  OnHoldReason,
  OnHoldSelection,
} from '../types'

const REASON_TO_EXCLUDE: Record<
  Exclude<OnHoldReason, 'DRAWBACK_PLANNED'>,
  ExcludedEntry['reason']
> = {
  PENDING_PSC: 'PENDING_PSC',
  OPEN_PROTEST: 'OPEN_PROTEST',
  DRAWBACK_FILED: 'DRAWBACK_FILED',
}

export interface OnHoldOutput {
  excludeEntries: ExcludedEntry[]
  drawbackSequencing: boolean
}

/**
 * PENDING_PSC / OPEN_PROTEST / DRAWBACK_FILED → hard exclusion.
 * DRAWBACK_PLANNED → keep the entry; raise the sequencing flag so
 * the pipeline knows to instruct the client on order of operations.
 */
export function buildOnHold(selections: OnHoldSelection[]): OnHoldOutput {
  const excludeEntries: ExcludedEntry[] = []
  let drawbackSequencing = false

  for (const s of selections) {
    if (s.reason === 'DRAWBACK_PLANNED') {
      drawbackSequencing = true
      continue
    }
    excludeEntries.push({
      entryNumber: s.entryNumber,
      reason: REASON_TO_EXCLUDE[s.reason],
    })
  }

  return { excludeEntries, drawbackSequencing }
}
