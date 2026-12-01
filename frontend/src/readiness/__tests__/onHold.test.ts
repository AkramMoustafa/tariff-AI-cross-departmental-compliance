import { describe, it, expect } from 'vitest'
import { buildOnHold } from '../lib/onHold'
import type { OnHoldSelection } from '../types'

describe('buildOnHold', () => {
  it('empty selection → empty exclusions, no sequencing flag', () => {
    const r = buildOnHold([])
    expect(r.excludeEntries).toEqual([])
    expect(r.drawbackSequencing).toBe(false)
  })

  it('maps PENDING_PSC / OPEN_PROTEST / DRAWBACK_FILED to exclusions with correct reason', () => {
    const sel: OnHoldSelection[] = [
      { entryNumber: 'A00000000001', reason: 'PENDING_PSC' },
      { entryNumber: 'B00000000002', reason: 'OPEN_PROTEST' },
      { entryNumber: 'C00000000003', reason: 'DRAWBACK_FILED' },
    ]
    const r = buildOnHold(sel)
    expect(r.excludeEntries).toEqual([
      { entryNumber: 'A00000000001', reason: 'PENDING_PSC' },
      { entryNumber: 'B00000000002', reason: 'OPEN_PROTEST' },
      { entryNumber: 'C00000000003', reason: 'DRAWBACK_FILED' },
    ])
    expect(r.drawbackSequencing).toBe(false)
  })

  it('DRAWBACK_PLANNED keeps the entry (no exclusion) and raises sequencing flag', () => {
    const r = buildOnHold([
      { entryNumber: 'AAA11111111', reason: 'DRAWBACK_PLANNED' },
    ])
    expect(r.excludeEntries).toEqual([])
    expect(r.drawbackSequencing).toBe(true)
  })

  it('mixed selection combines exclusions with sequencing flag', () => {
    const r = buildOnHold([
      { entryNumber: 'AAA11111111', reason: 'DRAWBACK_PLANNED' },
      { entryNumber: 'BBB22222222', reason: 'OPEN_PROTEST' },
    ])
    expect(r.excludeEntries).toEqual([
      { entryNumber: 'BBB22222222', reason: 'OPEN_PROTEST' },
    ])
    expect(r.drawbackSequencing).toBe(true)
  })
})
