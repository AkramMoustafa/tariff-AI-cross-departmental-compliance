// Entry number parsing / validation.
// CBP entry numbers are 11 characters, leading zeros must be preserved.

export interface ParsedEntries {
  valid: string[]
  invalid: string[]
}

/** Strip dashes and whitespace; preserve digits as string (leading zeros intact). */
export function normalizeEntry(raw: string): string {
  return raw.replace(/[-\s]/g, '').trim()
}

/** True if the string is exactly 11 characters and alphanumeric. */
export function isValidEntry(raw: string): boolean {
  const s = normalizeEntry(raw)
  return /^[A-Za-z0-9]{11}$/.test(s)
}

/** Split a pasted blob (CSV, newlines, semicolons) into normalized tokens. */
export function parseEntries(blob: string): ParsedEntries {
  const tokens = blob
    .split(/[,;\n\r\t]+/)
    .map((t) => normalizeEntry(t))
    .filter((t) => t.length > 0)

  const valid: string[] = []
  const invalid: string[] = []
  for (const t of tokens) {
    if (isValidEntry(t)) valid.push(t)
    else invalid.push(t)
  }
  return { valid, invalid }
}
