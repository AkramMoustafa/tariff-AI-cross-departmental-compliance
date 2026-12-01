import React from 'react'
import type { AnalyzedShipment } from '../../types'

interface Props {
  shipments: AnalyzedShipment[]
}

/**
 * Business exclusions (exempt tariff line, etc.) — the shipment is real
 * but carries no refundable amount. Different from RejectionsPanel,
 * which flags CBP-side rejections.
 */
export default function ExclusionList({ shipments }: Props) {
  const list = shipments.filter(
    (s) => s.exclusions.length > 0 && s.rejections.length === 0,
  )
  if (list.length === 0) return null

  return (
    <section className="mt-10 pt-5">
      <h2 className="font-serif text-2xl tracking-tight text-slate-900">
        Excluded from this refund
      </h2>
      <p className="text-xs text-slate-500 mt-1">
        These shipments won't be in the download — the tariff line carries
        no refundable amount.
      </p>

      <table className="w-full mt-4 text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-xs text-slate-500 text-left">
            <th className="py-2 font-medium">Shipment</th>
            <th className="py-2 font-medium">Country</th>
            <th className="py-2 font-medium">Reason</th>
          </tr>
        </thead>
        <tbody>
          {list.slice(0, 15).map((s) => (
            <tr key={s.entry.entryNumber} className="border-b border-slate-100 align-top">
              <td className="py-2 font-mono text-xs text-slate-800 pr-3">
                {s.entry.entryNumber}
              </td>
              <td className="py-2 text-slate-600 pr-3">{s.entry.country || '—'}</td>
              <td className="py-2 text-slate-800">{s.exclusions[0].reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {list.length > 15 && (
        <p className="text-xs text-slate-500 mt-3 italic">
          and {list.length - 15} more.
        </p>
      )}
    </section>
  )
}
