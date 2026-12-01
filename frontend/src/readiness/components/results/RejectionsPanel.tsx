import React from 'react'
import type { AnalyzedShipment } from '../../types'

interface Props {
  shipments: AnalyzedShipment[]
}

const usd2 = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n)

/**
 * Pre-flight warnings. Shipments here would be rejected by CBP as filed
 * (entry-type 23, nonzero value on a 9903 line, etc.). We hold them out
 * of the download and surface the reason.
 */
export default function RejectionsPanel({ shipments }: Props) {
  const list = shipments.filter((s) => s.rejections.length > 0)
  if (list.length === 0) return null

  return (
    <section className="mt-10 pt-5 border-t border-slate-200">
      <h2 className="font-serif text-2xl tracking-tight text-red-900">
        CBP will reject these unless fixed
      </h2>
      <p className="text-xs text-slate-500 mt-1">
        We've held them out of the download. Fix the issue and we can add them back.
      </p>

      <table className="w-full mt-4 text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-xs text-slate-500 text-left">
            <th className="py-2 font-medium">Shipment</th>
            <th className="py-2 font-medium">Country</th>
            <th className="py-2 font-medium">Reason</th>
            <th className="py-2 font-medium text-right">Duty affected</th>
          </tr>
        </thead>
        <tbody>
          {list.slice(0, 15).map((s) => (
            <tr key={s.entry.entryNumber} className="border-b border-slate-100 align-top">
              <td className="py-2 font-mono text-xs text-slate-800 pr-3">
                {s.entry.entryNumber}
              </td>
              <td className="py-2 text-slate-600 pr-3">{s.entry.country || '—'}</td>
              <td className="py-2 text-slate-800 pr-3">{s.rejections[0].reason}</td>
              <td className="py-2 text-right tabular-nums text-slate-900 whitespace-nowrap">
                {usd2(s.productDuty + s.entry.lines.filter((l) => l.hts.startsWith('9903')).reduce((a, l) => a + l.duty, 0))}
              </td>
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
