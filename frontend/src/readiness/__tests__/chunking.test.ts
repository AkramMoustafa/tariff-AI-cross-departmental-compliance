import { describe, it, expect } from 'vitest'
import { chunkEntries, chunkStrategyFor, SELF_FILE_CHUNK_SIZE } from '../lib/chunking'
import type { EntryRecord } from '../types'

function makeEntries(n: number, code = 'ABC'): EntryRecord[] {
  return Array.from({ length: n }, (_, i) => ({
    entryNumber: `${code}${String(i).padStart(8, '0')}`,
    lines: [],
  }))
}

const stub = (n: string): EntryRecord => ({ entryNumber: n, lines: [] })

describe('chunkStrategyFor', () => {
  it('self → by_count', () => {
    expect(chunkStrategyFor('self')).toBe('by_count')
  })
  it('broker → by_filer_code', () => {
    expect(chunkStrategyFor('broker')).toBe('by_filer_code')
  })
  it('mixed → by_filer_code', () => {
    expect(chunkStrategyFor('mixed')).toBe('by_filer_code')
  })
})

describe('chunkEntries', () => {
  it('self-file chunks by 9,999', () => {
    const entries = makeEntries(SELF_FILE_CHUNK_SIZE + 5)
    const chunks = chunkEntries(entries, 'self')
    expect(chunks).toHaveLength(2)
    expect(chunks[0].entries).toHaveLength(SELF_FILE_CHUNK_SIZE)
    expect(chunks[1].entries).toHaveLength(5)
  })

  it('broker-file produces one chunk per filer code', () => {
    const entries: EntryRecord[] = [
      stub('ABC11111111'),
      stub('DEF22222222'),
      stub('ABC33333333'),
      stub('GHI44444444'),
      stub('DEF55555555'),
    ]
    const chunks = chunkEntries(entries, 'broker')
    expect(chunks.map((c) => c.name)).toEqual([
      'cape-filer-ABC.json',
      'cape-filer-DEF.json',
      'cape-filer-GHI.json',
    ])
    expect(chunks[0].entries).toHaveLength(2)
    expect(chunks[1].entries).toHaveLength(2)
    expect(chunks[2].entries).toHaveLength(1)
  })

  it('switching from self to broker re-chunks by filer code', () => {
    const entries: EntryRecord[] = [
      stub('ABC11111111'),
      stub('DEF22222222'),
    ]
    const before = chunkEntries(entries, 'self')
    const after = chunkEntries(entries, 'broker')
    expect(before).toHaveLength(1)
    expect(before[0].entries).toHaveLength(2)
    expect(after).toHaveLength(2)
    expect(after.map((c) => c.name.startsWith('cape-filer-'))).toEqual([true, true])
  })
})
