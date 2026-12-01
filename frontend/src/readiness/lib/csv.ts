// Small CSV parser tailored to ES-003 exports.
// Handles quoted fields with embedded commas, doubled-quote escapes, CRLF.

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += c
      }
    } else if (c === '"') {
      inQuotes = true
    } else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (c === '\r') {
      // ignore, handled by \n
    } else {
      field += c
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((cell) => cell.trim().length > 0))
}

export interface CsvTable {
  headers: string[]
  rows: Record<string, string>[]
}

export function toTable(rows: string[][]): CsvTable {
  if (rows.length === 0) return { headers: [], rows: [] }
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'))
  const out: Record<string, string>[] = []
  for (let i = 1; i < rows.length; i++) {
    const r: Record<string, string> = {}
    headers.forEach((h, idx) => {
      r[h] = (rows[i][idx] ?? '').trim()
    })
    out.push(r)
  }
  return { headers, rows: out }
}
