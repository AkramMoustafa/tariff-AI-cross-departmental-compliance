// Descriptive "what we found" facts about a set of entries.
// Numeric refundability lives in analysis.ts; this file is purely
// descriptive shape — brokers, dates, entry types, recon flags.

import type { BrokerFinding, DerivedFacts, EntryRecord } from '../types'

const RECON_ENTRY_TYPES = new Set(['01', '02', '06'])

export function filerCodeOf(entryNumber: string): string {
  return entryNumber.slice(0, 3)
}

function buildBrokers(entries: EntryRecord[]): BrokerFinding[] {
  const counts = new Map<string, number>()
  for (const e of entries) {
    const code = filerCodeOf(e.entryNumber)
    if (!code) continue
    counts.set(code, (counts.get(code) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([filerCode, entryCount]) => ({ filerCode, entryCount }))
    .sort((a, b) => b.entryCount - a.entryCount)
}

function buildDateRange(entries: EntryRecord[]): DerivedFacts['dateRange'] {
  const stamps: number[] = []
  for (const e of entries) {
    if (!e.entrySummaryDate) continue
    const t = Date.parse(e.entrySummaryDate)
    if (!Number.isNaN(t)) stamps.push(t)
  }
  if (stamps.length === 0) return null
  return {
    start: new Date(Math.min(...stamps)).toISOString().slice(0, 10),
    end:   new Date(Math.max(...stamps)).toISOString().slice(0, 10),
  }
}

function buildReconFlagged(entries: EntryRecord[]): string[] {
  const out: string[] = []
  for (const e of entries) {
    if (!e.entryType) continue
    if (!RECON_ENTRY_TYPES.has(e.entryType)) continue
    if (!e.reconciliationFlagged) continue
    out.push(e.entryNumber)
  }
  return out
}

function buildEntryTypes(entries: EntryRecord[]): string[] {
  const s = new Set<string>()
  for (const e of entries) if (e.entryType) s.add(e.entryType)
  return Array.from(s).sort()
}

function countDistinctHts(entries: EntryRecord[]): number {
  const s = new Set<string>()
  for (const e of entries) for (const l of e.lines) if (l.hts) s.add(l.hts)
  return s.size
}

export function deriveFromEntries(
  entries: EntryRecord[],
  linesRead: number = 0,
): DerivedFacts {
  return {
    shipmentCount: entries.length,
    brokers: buildBrokers(entries),
    dateRange: buildDateRange(entries),
    reconFlagged: buildReconFlagged(entries),
    entryTypesPresent: buildEntryTypes(entries),
    distinctHtsCount: countDistinctHts(entries),
    linesRead,
  }
}
