// Load ES-003 CSV rows into aggregated EntryRecord[].
//
// The ES-003 export is line-level: each entry summary appears once per
// HTS line. We group rows sharing the same entry number into a single
// EntryRecord and keep the individual lines so the tariff classifier
// can apply per-line rules downstream.

import type { CsvTable } from './csv'
import type { EntryRecord, LineRecord } from '../types'
import { normalizeEntry, isValidEntry } from './entries'

const ENTRY_NUMBER_KEYS = [
  'entry_summary_number',
  'entry_number',
  'entry_no',
  'entry_num',
  'entryno',
  'entry',
]
const ENTRY_TYPE_KEYS = ['entry_type', 'type', 'entry_type_code']
const RECON_KEYS = [
  'reconciliation_flag',
  'recon_flag',
  'reconciliation',
  'recon',
]
const DATE_KEYS = [
  'entry_summary_date',
  'summary_date',
  'entry_date',
  'date',
]
const LIQ_DATE_KEYS = ['liquidation_date', 'liq_date']
const LIQ_STATUS_KEYS = ['liquidation_status', 'liq_status', 'liquidation']
const HTS_KEYS = ['hts_number', 'hts', 'hts_code', 'tariff_number']
const COUNTRY_KEYS = ['country_of_origin', 'country', 'origin']
const VALUE_KEYS = [
  'line_goods_value_amount',
  'goods_value',
  'line_value',
  'value',
]
const RATE_KEYS = ['line_tariff_duty_rate', 'duty_rate', 'rate']
const DUTY_KEYS = [
  'line_tariff_duty_amount',
  'line_duty_amount',
  'duty_amount',
  'duty',
]
const LINE_NO_KEYS = ['line_number', 'line_no', 'line']

function pick(row: Record<string, string>, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = row[k]
    if (v !== undefined && v !== '') return v
  }
  return undefined
}

function parseReconFlag(v: string | undefined): boolean | undefined {
  if (v === undefined) return undefined
  const s = v.toLowerCase().trim()
  if (['y', 'yes', 'true', '1', 'x'].includes(s)) return true
  if (['n', 'no', 'false', '0', ''].includes(s)) return false
  return undefined
}

function parseNumber(v: string | undefined): number {
  if (v === undefined || v === '') return 0
  const cleaned = String(v).replace(/[$,\s]/g, '').trim()
  if (cleaned === '') return 0
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}

function normalizeDate(v: string | undefined): string | undefined {
  if (!v) return undefined
  const t = v.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10)
  const m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (m) {
    const mm = m[1].padStart(2, '0')
    const dd = m[2].padStart(2, '0')
    let yyyy = m[3]
    if (yyyy.length === 2) yyyy = (Number(yyyy) > 50 ? '19' : '20') + yyyy
    return `${yyyy}-${mm}-${dd}`
  }
  return t
}

export interface LoadResult {
  entries: EntryRecord[]
  linesRead: number
  skipped: number
}

export function loadEntriesFromTable(table: CsvTable): LoadResult {
  const bucket = new Map<string, EntryRecord>()
  let linesRead = 0
  let skipped = 0

  for (const row of table.rows) {
    linesRead += 1

    const raw = pick(row, ENTRY_NUMBER_KEYS)
    if (!raw) { skipped += 1; continue }
    const entryNumber = normalizeEntry(raw)
    if (!isValidEntry(entryNumber)) { skipped += 1; continue }

    const line: LineRecord = {
      lineNumber: Number(pick(row, LINE_NO_KEYS)) || undefined,
      hts: pick(row, HTS_KEYS) ?? '',
      country: (pick(row, COUNTRY_KEYS) ?? '').toUpperCase() || undefined,
      value: parseNumber(pick(row, VALUE_KEYS)),
      rate: parseNumber(pick(row, RATE_KEYS)),
      duty: parseNumber(pick(row, DUTY_KEYS)),
    }

    let entry = bucket.get(entryNumber)
    if (!entry) {
      entry = {
        entryNumber,
        entryType: pick(row, ENTRY_TYPE_KEYS)?.padStart(2, '0'),
        reconciliationFlagged: parseReconFlag(pick(row, RECON_KEYS)),
        entrySummaryDate: normalizeDate(pick(row, DATE_KEYS)),
        liquidationDate: normalizeDate(pick(row, LIQ_DATE_KEYS)),
        liquidationStatus: pick(row, LIQ_STATUS_KEYS),
        country: line.country,
        lines: [],
      }
      bucket.set(entryNumber, entry)
    } else {
      // Any later row may set recon flag or country if the first was blank.
      if (entry.country === undefined && line.country) entry.country = line.country
      if (entry.reconciliationFlagged === undefined) {
        entry.reconciliationFlagged = parseReconFlag(pick(row, RECON_KEYS))
      }
    }
    entry.lines.push(line)
  }

  return { entries: Array.from(bucket.values()), linesRead, skipped }
}
