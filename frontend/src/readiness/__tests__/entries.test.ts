import { describe, it, expect } from 'vitest'
import { normalizeEntry, isValidEntry, parseEntries } from '../lib/entries'

describe('entry number parsing', () => {
  it('strips dashes and whitespace', () => {
    expect(normalizeEntry('123-45-67890-1')).toBe('12345678901')
    expect(normalizeEntry('  12345678901  ')).toBe('12345678901')
  })

  it('preserves leading zeros', () => {
    expect(normalizeEntry('001-23456789')).toBe('00123456789')
    expect(isValidEntry('001-23456789')).toBe(true)
    const p = parseEntries('001-23456789')
    expect(p.valid).toEqual(['00123456789'])
  })

  it('accepts exactly 11 chars', () => {
    expect(isValidEntry('12345678901')).toBe(true)
    expect(isValidEntry('1234567890')).toBe(false)
    expect(isValidEntry('123456789012')).toBe(false)
  })

  it('parses CSV, semicolons, and newlines', () => {
    const blob = '12345678901, 22345678902\n32345678903;42345678904'
    const p = parseEntries(blob)
    expect(p.valid).toEqual([
      '12345678901',
      '22345678902',
      '32345678903',
      '42345678904',
    ])
    expect(p.invalid).toEqual([])
  })

  it('surfaces invalid tokens without crashing', () => {
    const p = parseEntries('12345678901, nope, 001-23-45-6789')
    expect(p.valid).toEqual(['12345678901', '00123456789'])
    expect(p.invalid).toEqual(['nope'])
  })
})
