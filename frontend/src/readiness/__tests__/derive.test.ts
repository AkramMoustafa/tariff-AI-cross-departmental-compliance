import { describe, it, expect } from 'vitest'
import { deriveFromEntries, filerCodeOf } from '../lib/derive'
import type { EntryRecord } from '../types'

const shipment = (n: string, extras: Partial<EntryRecord> = {}): EntryRecord => ({
  entryNumber: n,
  lines: [],
  ...extras,
})

describe('filerCodeOf', () => {
  it('returns the first 3 characters, preserving leading zeros', () => {
    expect(filerCodeOf('00123456789')).toBe('001')
    expect(filerCodeOf('ABC12345678')).toBe('ABC')
  })
})

describe('deriveFromEntries', () => {
  it('groups by filer code with counts, sorted by frequency', () => {
    const d = deriveFromEntries([
      shipment('ABC11111111'),
      shipment('ABC22222222'),
      shipment('DEF11111111'),
      shipment('ABC33333333'),
    ])
    expect(d.brokers).toEqual([
      { filerCode: 'ABC', entryCount: 3 },
      { filerCode: 'DEF', entryCount: 1 },
    ])
  })

  it('preserves leading zeros in filer codes', () => {
    const d = deriveFromEntries([
      shipment('00123456789'),
      shipment('00187654321'),
    ])
    expect(d.brokers).toEqual([{ filerCode: '001', entryCount: 2 }])
  })

  it('date range is min/max over entrySummaryDate', () => {
    const d = deriveFromEntries([
      shipment('A11111111111', { entrySummaryDate: '2025-03-01' }),
      shipment('A22222222222', { entrySummaryDate: '2025-06-15' }),
      shipment('A33333333333', { entrySummaryDate: '2025-05-01' }),
    ])
    expect(d.dateRange).toEqual({ start: '2025-03-01', end: '2025-06-15' })
  })

  it('recon flag requires entry type ∈ {01,02,06} AND flag=true', () => {
    const d = deriveFromEntries([
      shipment('A00000000001', { entryType: '01', reconciliationFlagged: true }),
      shipment('A00000000002', { entryType: '02', reconciliationFlagged: true }),
      shipment('A00000000003', { entryType: '06', reconciliationFlagged: true }),
      shipment('A00000000004', { entryType: '01', reconciliationFlagged: false }),
      shipment('A00000000005', { entryType: '03', reconciliationFlagged: true }),
    ])
    expect(d.reconFlagged).toEqual([
      'A00000000001',
      'A00000000002',
      'A00000000003',
    ])
  })

  it('lists distinct entry types in sorted order', () => {
    const d = deriveFromEntries([
      shipment('A11111111111', { entryType: '01' }),
      shipment('A22222222222', { entryType: '06' }),
      shipment('A33333333333', { entryType: '01' }),
      shipment('A44444444444', { entryType: '02' }),
    ])
    expect(d.entryTypesPresent).toEqual(['01', '02', '06'])
  })

  it('counts distinct HTS across all lines', () => {
    const d = deriveFromEntries([
      shipment('A11111111111', {
        lines: [
          { hts: '9403.60.8081', value: 0, rate: 0, duty: 0 },
          { hts: '9903.01.24', value: 0, rate: 0.2, duty: 0 },
        ],
      }),
      shipment('A22222222222', {
        lines: [
          { hts: '9403.60.8081', value: 0, rate: 0, duty: 0 },
        ],
      }),
    ])
    expect(d.distinctHtsCount).toBe(2)
  })
})
