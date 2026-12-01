import React, { useMemo, useState } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import type {
  EntryRecord,
  OnHoldReason,
  OnHoldSelection,
} from '../../types'

interface Props {
  entries: EntryRecord[]
  selections: OnHoldSelection[]
  onChange: (next: OnHoldSelection[]) => void
  onConfirmNothing: () => void
}

const REASON_OPTIONS: { value: OnHoldReason; label: string }[] = [
  { value: 'PENDING_PSC', label: 'Correction pending' },
  { value: 'OPEN_PROTEST', label: 'Open protest' },
  { value: 'DRAWBACK_FILED', label: 'Drawback already filed' },
  { value: 'DRAWBACK_PLANNED', label: 'Drawback planned' },
]

export default function OnHoldStep({
  entries,
  selections,
  onChange,
  onConfirmNothing,
}: Props) {
  const reduce = useReducedMotion()
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')

  const selectionMap = useMemo(() => {
    const m = new Map<string, OnHoldReason>()
    for (const s of selections) m.set(s.entryNumber, s.reason)
    return m
  }, [selections])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return entries.slice(0, 500)
    return entries
      .filter((e) => e.entryNumber.toLowerCase().includes(q))
      .slice(0, 500)
  }, [entries, query])

  function setReason(entryNumber: string, reason: OnHoldReason | null) {
    const next = selections.filter((s) => s.entryNumber !== entryNumber)
    if (reason) next.push({ entryNumber, reason })
    onChange(next)
  }

  return (
    <section className="mt-12 pt-6 border-t border-slate-200">
      <div className="text-xs text-slate-500 mb-1">One question</div>
      <h2 className="font-serif text-3xl tracking-tight text-slate-900">
        Anything on hold?
      </h2>
      <p className="mt-2 text-sm text-slate-600 max-w-2xl">
        A pending correction, an open protest, or a drawback claim. If none
        of that applies, one click finishes.
      </p>

      {!expanded && (
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onConfirmNothing}
            className="bg-slate-900 text-white text-sm font-medium px-5 py-2.5 hover:bg-black focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            Nothing on hold
          </button>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="border border-slate-300 bg-white text-slate-800 text-sm font-medium px-4 py-2.5 hover:border-slate-500"
          >
            Let me check a few
          </button>
        </div>
      )}

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={reduce ? false : { opacity: 0, height: 0 }}
            animate={reduce ? {} : { opacity: 1, height: 'auto' }}
            exit={reduce ? {} : { opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="mt-5 border border-slate-200 bg-stone-50 p-3">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search shipment numbers…"
                className="w-full border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:border-slate-500"
              />
            </div>
            <div className="border border-t-0 border-slate-200 max-h-[380px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white z-10">
                  <tr className="border-b border-slate-200 text-xs text-slate-500 text-left">
                    <th className="py-2 px-3 font-medium">Shipment</th>
                    <th className="py-2 px-3 font-medium">Date</th>
                    <th className="py-2 px-3 font-medium">Country</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 px-3 font-medium">On hold?</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => {
                    const sel = selectionMap.get(e.entryNumber) ?? ''
                    return (
                      <tr
                        key={e.entryNumber}
                        className={`border-b border-slate-100 ${sel ? 'bg-amber-50/50' : ''}`}
                      >
                        <td className="py-1.5 px-3 font-mono text-xs text-slate-800">
                          {e.entryNumber}
                        </td>
                        <td className="py-1.5 px-3 text-slate-600">
                          {e.entrySummaryDate ?? '—'}
                        </td>
                        <td className="py-1.5 px-3 text-slate-600">
                          {e.country ?? '—'}
                        </td>
                        <td className="py-1.5 px-3 text-slate-600">
                          {e.liquidationStatus ?? '—'}
                        </td>
                        <td className="py-1.5 px-3">
                          <select
                            value={sel}
                            onChange={(ev) =>
                              setReason(
                                e.entryNumber,
                                ev.target.value === ''
                                  ? null
                                  : (ev.target.value as OnHoldReason),
                              )
                            }
                            className="border border-slate-300 bg-white px-2 py-1 text-xs focus:outline-none focus:border-slate-500"
                          >
                            <option value="">Not on hold</option>
                            {REASON_OPTIONS.map((r) => (
                              <option key={r.value} value={r.value}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    )
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-sm text-slate-500">
                        No shipments match "{query}".
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {entries.length > filtered.length && !query && (
              <p className="mt-2 text-xs text-slate-500">
                Showing first {filtered.length} of {entries.length}. Search to narrow.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onConfirmNothing}
                className="bg-slate-900 text-white text-sm font-medium px-5 py-2.5 hover:bg-black"
              >
                Continue with {selections.length} on hold
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="border border-slate-200 bg-white text-slate-700 text-sm font-medium px-4 py-2.5 hover:border-slate-500"
              >
                Collapse
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
