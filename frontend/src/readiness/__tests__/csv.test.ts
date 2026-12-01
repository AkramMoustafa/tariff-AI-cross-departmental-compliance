import { describe, it, expect } from 'vitest'
import { parseCsv, toTable } from '../lib/csv'
import { loadEntriesFromTable } from '../lib/entryLoader'

describe('CSV parser', () => {
  it('handles quoted fields with embedded commas', () => {
    const rows = parseCsv(
      'entry_number,description\nABC11111111,"Widgets, red"\n',
    )
    expect(rows).toEqual([
      ['entry_number', 'description'],
      ['ABC11111111', 'Widgets, red'],
    ])
  })

  it('doubled-quote escape', () => {
    const rows = parseCsv('a,b\nfoo,"He said ""hi"""\n')
    expect(rows[1][1]).toBe('He said "hi"')
  })

  it('accepts CRLF line endings', () => {
    const rows = parseCsv('a,b\r\n1,2\r\n3,4\r\n')
    expect(rows).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ])
  })
})

describe('loadEntriesFromTable — column aliases', () => {
  it('accepts ES-003 "Entry Summary Number"', () => {
    const raw = parseCsv(
      'Entry Summary Number,Entry Type,Entry Summary Date,Reconciliation Flag\n' +
        'ABC10000000,01,06/16/2025,N\n',
    )
    const { entries, skipped } = loadEntriesFromTable(toTable(raw))
    expect(skipped).toBe(0)
    expect(entries).toHaveLength(1)
    expect(entries[0].entryNumber).toBe('ABC10000000')
    expect(entries[0].reconciliationFlagged).toBe(false)
  })

  it('normalizes M/D/YYYY dates to ISO', () => {
    const raw = parseCsv('entry_number,date\nABC10000000,12/01/2025\n')
    const { entries } = loadEntriesFromTable(toTable(raw))
    expect(entries[0].entrySummaryDate).toBe('2025-12-01')
  })

  it('preserves leading zeros and strips dashes', () => {
    const raw = parseCsv('Entry Number\n001-2345-6789\n')
    const { entries } = loadEntriesFromTable(toTable(raw))
    expect(entries[0].entryNumber).toBe('00123456789')
  })

  it('skips rows without a valid 11-char entry number', () => {
    const raw = parseCsv('entry_number\n123\nABC12345678\n')
    const { entries, skipped } = loadEntriesFromTable(toTable(raw))
    expect(entries).toHaveLength(1)
    expect(skipped).toBe(1)
  })
})

describe('loadEntriesFromTable — line preservation', () => {
  it('keeps each HTS line under the aggregated entry', () => {
    const raw = parseCsv(
      'Entry Summary Number,Entry Type,Entry Summary Date,HTS Number,Line Goods Value Amount,Line Tariff Duty Rate,Line Tariff Duty Amount,Country Of Origin,Reconciliation Flag\n' +
        'ABC20000000,01,12/01/2025,9403.30.8000,99461.76,0.0725,7210.98,CN,Y\n' +
        'ABC20000000,01,12/01/2025,9403.60.8081,27214.49,0.0432,1175.67,CN,Y\n' +
        'ABC20000000,01,12/01/2025,9903.01.24,0,0.20,31155.34,CN,Y\n',
    )
    const { entries, linesRead } = loadEntriesFromTable(toTable(raw))
    expect(linesRead).toBe(3)
    expect(entries).toHaveLength(1)
    const e = entries[0]
    expect(e.lines).toHaveLength(3)
    expect(e.lines.map((l) => l.hts)).toEqual([
      '9403.30.8000',
      '9403.60.8081',
      '9903.01.24',
    ])
    expect(e.country).toBe('CN')
    expect(e.reconciliationFlagged).toBe(true)
    expect(e.entrySummaryDate).toBe('2025-12-01')
  })

  it('groups multiple entries and reports linesRead', () => {
    const raw = parseCsv(
      'Entry Summary Number,HTS Number,Line Goods Value Amount,Line Tariff Duty Rate,Line Tariff Duty Amount\n' +
        'ABC10000000,9903.01.24,0,0.20,100\n' +
        'ABC10000000,9903.01.24,0,0.20,50\n' +
        'DEF10000000,9903.88.15,0,0.25,25\n',
    )
    const { entries, linesRead } = loadEntriesFromTable(toTable(raw))
    expect(linesRead).toBe(3)
    expect(entries.map((e) => e.entryNumber).sort()).toEqual([
      'ABC10000000',
      'DEF10000000',
    ])
    expect(entries.find((e) => e.entryNumber === 'ABC10000000')!.lines).toHaveLength(2)
  })
})
