import React from 'react'
import type { Analysis } from '../../types'

interface Props {
  analysis: Analysis
}

const usd = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Math.round(n))

const int = (n: number) => new Intl.NumberFormat('en-US').format(Math.round(n))

export default function RecoverySummary({ analysis }: Props) {
  const { collectible, interest, buckets, counts } = analysis

  return (
    <section className="pb-10 border-b border-slate-200">
      <div className="text-xs text-slate-500 mb-2">Estimated recovery</div>
      <div
        className="font-serif tabular-nums text-slate-900 leading-[0.98] tracking-[-0.035em]"
        style={{ fontSize: 'clamp(64px, 12vw, 140px)' }}
      >
        {usd(collectible)}
      </div>
      <p className="mt-5 text-sm text-slate-600 max-w-2xl">
        Across {int(counts.phase1 + counts.phase2 + counts.pending)} shipments
        in your file. Plus an estimated{' '}
        <span className="tabular-nums">{usd(interest)}</span> in interest at 6%.
      </p>
      <p className="mt-4 pt-4 text-xs text-slate-500 border-t border-dashed border-slate-200">
        Estimates only. CBP calculates final amounts from its own records.
      </p>

      <div className="mt-8 grid grid-cols-2 md:grid-cols-4 border-t border-slate-200">
        <Cell
          label="Collectible now"
          amount={usd(buckets.phase1)}
          note={`${int(counts.phase1)} shipment${counts.phase1 === 1 ? '' : 's'} · unliquidated or recent`}
        />
        <Cell
          label="Needs true-up first"
          amount={usd(buckets.phase2)}
          note={`${int(counts.phase2)} shipment${counts.phase2 === 1 ? '' : 's'} · reconciliation flagged`}
        />
        <Cell
          label="Pays later"
          amount={usd(buckets.pending)}
          note={`${int(counts.pending)} shipment${counts.pending === 1 ? '' : 's'} · under review or suspended`}
        />
        <Cell
          label="At risk"
          amount={usd(buckets.atRisk)}
          note={`${int(counts.atRisk)} shipment${counts.atRisk === 1 ? '' : 's'} · finally liquidated, past window`}
          tone="risk"
        />
      </div>
    </section>
  )
}

function Cell({
  label,
  amount,
  note,
  tone,
}: {
  label: string
  amount: string
  note: string
  tone?: 'risk'
}) {
  return (
    <div className="border-r border-slate-100 last:border-r-0 py-5 pr-5 first:pl-0 pl-5 md:first:pl-6 md:pl-6">
      <div className="text-xs text-slate-500">{label}</div>
      <div
        className={`mt-2 font-serif tabular-nums leading-tight tracking-[-0.01em] ${
          tone === 'risk' ? 'text-red-900' : 'text-slate-900'
        }`}
        style={{ fontSize: '30px' }}
      >
        {amount}
      </div>
      <div className="mt-1 text-xs text-slate-500">{note}</div>
    </div>
  )
}
