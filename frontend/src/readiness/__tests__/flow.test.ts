// End-to-end assertions on the upload-first pipeline: entries →
// derive + analyze → assembleProfile → chunking.

import { describe, it, expect } from 'vitest'
import { deriveFromEntries } from '../lib/derive'
import { analyzeEntries } from '../lib/analysis'
import { assembleProfile } from '../lib/profile'
import { chunkEntries } from '../lib/chunking'
import type { EntryRecord, OnHoldSelection } from '../types'

const FIXED_TIME = '2026-09-13T00:00:00.000Z'
const TODAY = new Date(FIXED_TIME)

const ENTRIES: EntryRecord[] = [
  {
    entryNumber: 'ABC11111111',
    country: 'CN',
    entryType: '01',
    entrySummaryDate: '2025-03-14',
    liquidationStatus: 'Not Liquidated',
    lines: [
      { hts: '9403.60.8081', value: 21000, rate: 0.05, duty: 1050 },
      { hts: '9903.01.24', value: 0, rate: 0.20, duty: 4200 },
    ],
  },
  {
    entryNumber: 'ABC22222222',
    country: 'CN',
    entryType: '01',
    entrySummaryDate: '2025-03-18',
    liquidationStatus: 'Not Liquidated',
    lines: [
      { hts: '9403.60.8081', value: 19000, rate: 0.05, duty: 950 },
      { hts: '9903.01.24', value: 0, rate: 0.20, duty: 3800 },
    ],
  },
  {
    entryNumber: 'DEF11111111',
    country: 'MX',
    entryType: '02',
    entrySummaryDate: '2025-04-11',
    liquidationStatus: 'Not Liquidated',
    reconciliationFlagged: true,
    lines: [
      { hts: '8471.30.0100', value: 40000, rate: 0.03, duty: 1200 },
      { hts: '9903.01.01', value: 0, rate: 0.25, duty: 10000 },
    ],
  },
]

describe('happy path — nothing on hold', () => {
  it('produces an empty excludeEntries and clean bucket split', () => {
    const derived = deriveFromEntries(ENTRIES, 6)
    const analysis = analyzeEntries(ENTRIES, TODAY)
    const profile = assembleProfile({
      clientId: 'c',
      entries: ENTRIES,
      derived,
      analysis,
      onHold: [],
      settings: { submitMethod: 'self' },
      completedAt: FIXED_TIME,
    })
    expect(profile.excludeEntries).toEqual([])
    expect(profile.pipelineFlags.chunkStrategy).toBe('by_count')
    expect(analysis.buckets.phase1).toBeCloseTo(4200 + 3800, 2)
    expect(analysis.buckets.phase2).toBeCloseTo(10000, 2)
    expect(analysis.buckets.atRisk).toBe(0)
    expect(analysis.collectible).toBeCloseTo(4200 + 3800 + 10000, 2)
  })
})

describe('on-hold selections populate excludeEntries', () => {
  it('maps each reason correctly', () => {
    const derived = deriveFromEntries(ENTRIES)
    const analysis = analyzeEntries(ENTRIES, TODAY)
    const onHold: OnHoldSelection[] = [
      { entryNumber: 'ABC11111111', reason: 'PENDING_PSC' },
      { entryNumber: 'ABC22222222', reason: 'OPEN_PROTEST' },
      { entryNumber: 'DEF11111111', reason: 'DRAWBACK_PLANNED' },
    ]
    const profile = assembleProfile({
      clientId: 'c',
      entries: ENTRIES,
      derived,
      analysis,
      onHold,
      settings: { submitMethod: 'self' },
      completedAt: FIXED_TIME,
    })
    expect(profile.excludeEntries).toEqual([
      { entryNumber: 'ABC11111111', reason: 'PENDING_PSC' },
      { entryNumber: 'ABC22222222', reason: 'OPEN_PROTEST' },
    ])
    expect(profile.pipelineFlags.drawbackSequencing).toBe(true)
  })
})

describe('switching submit setting re-chunks by filer code', () => {
  it('self → 1 chunk; broker → one per filer code', () => {
    const selfChunks = chunkEntries(ENTRIES, 'self')
    const brokerChunks = chunkEntries(ENTRIES, 'broker')
    expect(selfChunks).toHaveLength(1)
    expect(brokerChunks).toHaveLength(2)
    expect(brokerChunks.map((c) => c.name.startsWith('cape-filer-'))).toEqual([true, true])
  })
})

describe('download reachability — checklist never blocks', () => {
  it('profile assembled even with ACH untouched', () => {
    const derived = deriveFromEntries(ENTRIES)
    const analysis = analyzeEntries(ENTRIES, TODAY)
    const profile = assembleProfile({
      clientId: 'c',
      entries: ENTRIES,
      derived,
      analysis,
      onHold: [],
      settings: { submitMethod: 'self' },
      completedAt: FIXED_TIME,
    })
    expect(profile.blockers.some((b) => b.severity === 'blocking')).toBe(false)
  })
})

describe('derived facts propagate into answers', () => {
  it('Q7 becomes yes when the file has recon-flagged entries', () => {
    const derived = deriveFromEntries(ENTRIES)
    const analysis = analyzeEntries(ENTRIES, TODAY)
    const profile = assembleProfile({
      clientId: 'c',
      entries: ENTRIES,
      derived,
      analysis,
      onHold: [],
      settings: { submitMethod: 'self' },
      completedAt: FIXED_TIME,
    })
    expect(profile.answers.q7).toMatchObject({ value: 'yes' })
    expect(profile.pipelineFlags.phase2Eligible).toBe(true)
  })

  it('Q8 broker list matches derived filer codes', () => {
    const derived = deriveFromEntries(ENTRIES)
    const analysis = analyzeEntries(ENTRIES, TODAY)
    const profile = assembleProfile({
      clientId: 'c',
      entries: ENTRIES,
      derived,
      analysis,
      onHold: [],
      settings: { submitMethod: 'self' },
      completedAt: FIXED_TIME,
    })
    expect(profile.declaredBrokers.map((b) => b.filerCode).sort()).toEqual([
      'ABC', 'DEF',
    ])
  })
})
