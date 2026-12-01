// File chunking. Self-file → chunk by count (9,999). Broker/mixed →
// chunk per filer code, one file per broker.

import { filerCodeOf } from './derive'
import type { EntryRecord, SubmitMethod } from '../types'

export const SELF_FILE_CHUNK_SIZE = 9999

export interface Chunk {
  name: string
  entries: EntryRecord[]
}

export function chunkStrategyFor(
  method: SubmitMethod,
): 'by_count' | 'by_filer_code' {
  return method === 'self' ? 'by_count' : 'by_filer_code'
}

export function chunkEntries(
  entries: EntryRecord[],
  method: SubmitMethod,
): Chunk[] {
  if (chunkStrategyFor(method) === 'by_count') {
    const out: Chunk[] = []
    for (let i = 0; i < entries.length; i += SELF_FILE_CHUNK_SIZE) {
      const slice = entries.slice(i, i + SELF_FILE_CHUNK_SIZE)
      out.push({
        name: `cape-part-${String(out.length + 1).padStart(2, '0')}.json`,
        entries: slice,
      })
    }
    return out
  }

  // Per filer code.
  const buckets = new Map<string, EntryRecord[]>()
  for (const e of entries) {
    const code = filerCodeOf(e.entryNumber)
    const arr = buckets.get(code) ?? []
    arr.push(e)
    buckets.set(code, arr)
  }
  return Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([code, arr]) => ({
      name: `cape-filer-${code}.json`,
      entries: arr,
    }))
}
