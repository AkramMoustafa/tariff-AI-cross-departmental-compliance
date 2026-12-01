import React from 'react'
import type { DerivedFacts } from '../../types'

interface Props {
  derived: DerivedFacts
}

const int = (n: number) => new Intl.NumberFormat('en-US').format(n)

export default function DerivedFactsPanel({ derived }: Props) {
  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl tracking-tight text-slate-900">
        What we found in your file
      </h2>
      <p className="text-xs text-slate-500 mt-1">
        Read straight from your data — nothing to enter.
      </p>

      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6 border-t border-slate-200 pt-5">
        <Fact label="Brokers">
          {derived.brokers.length === 0 ? (
            <span className="text-slate-400">—</span>
          ) : (
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {derived.brokers.map((b) => (
                <span key={b.filerCode} className="inline-flex items-baseline gap-1.5">
                  <code className="font-mono text-xs bg-stone-50 border border-slate-200 px-1.5 py-0.5 text-slate-800">
                    {b.filerCode}
                  </code>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {int(b.entryCount)}
                  </span>
                </span>
              ))}
            </div>
          )}
        </Fact>

        <Fact label="Date range">
          {derived.dateRange
            ? `${derived.dateRange.start} to ${derived.dateRange.end}`
            : '—'}
        </Fact>

        <Fact label="Shipments">
          <span className="tabular-nums">{int(derived.shipmentCount)} total</span>
        </Fact>

        <Fact label="Tariff lines read">
          <span className="tabular-nums">{int(derived.linesRead)}</span>
        </Fact>

        <Fact label="Reconciliation-flagged">
          {derived.reconFlagged.length > 0
            ? `${int(derived.reconFlagged.length)} shipment${derived.reconFlagged.length === 1 ? '' : 's'} — Phase 2 eligible`
            : 'None'}
        </Fact>

        <Fact label="Entry types present">
          {derived.entryTypesPresent.length > 0
            ? derived.entryTypesPresent.join(', ')
            : '—'}
        </Fact>
      </div>
    </section>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-slate-500 mb-1">{label}</div>
      <div className="text-sm text-slate-900">{children}</div>
    </div>
  )
}
