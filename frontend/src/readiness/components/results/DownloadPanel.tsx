import React, { useMemo, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import type {
  AnalysisSettings,
  AnalyzedShipment,
  EntryRecord,
  ReadinessProfile,
  SubmitMethod,
} from '../../types'
import { chunkEntries } from '../../lib/chunking'

interface Props {
  entries: EntryRecord[]
  shipments: AnalyzedShipment[]
  settings: AnalysisSettings
  onSettingsChange: (next: AnalysisSettings) => void
  profile: ReadinessProfile
}

const ACH_GUIDE_URL = 'https://www.cbp.gov/trade/automated/ace-refund-ach'
const int = (n: number) => new Intl.NumberFormat('en-US').format(n)

export default function DownloadPanel({
  entries,
  shipments,
  settings,
  onSettingsChange,
  profile,
}: Props) {
  const [offsetOpen, setOffsetOpen] = useState(false)

  const includable = useMemo(() => {
    const excludedSet = new Set(profile.excludeEntries.map((e) => e.entryNumber))
    const collectible = new Set(
      shipments
        .filter((s) => s.phase === 'phase1' || s.phase === 'phase2' || s.phase === 'pending')
        .map((s) => s.entry.entryNumber),
    )
    return entries.filter(
      (e) => collectible.has(e.entryNumber) && !excludedSet.has(e.entryNumber),
    )
  }, [entries, shipments, profile.excludeEntries])

  const chunks = useMemo(
    () => chunkEntries(includable, settings.submitMethod),
    [includable, settings.submitMethod],
  )

  function switchMethod(next: SubmitMethod) {
    onSettingsChange({ ...settings, submitMethod: next })
  }

  function downloadCsv() {
    for (const c of chunks) {
      const seen = new Set<string>()
      const numbers: string[] = []
      for (const e of c.entries) {
        if (!seen.has(e.entryNumber)) {
          seen.add(e.entryNumber)
          numbers.push(e.entryNumber)
        }
      }
      const body = ['Entry Number', ...numbers.map((n) => `'${n}`)].join('\r\n') + '\r\n'
      const blob = new Blob([body], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = c.name.replace(/\.json$/, '.csv')
      a.click()
      URL.revokeObjectURL(url)
    }
  }

  const chunkLine =
    settings.submitMethod === 'self'
      ? `One file, chunked at 9,999 shipments if larger.`
      : 'One file per broker filer code.'

  return (
    <section id="download-panel" className="mt-10 pt-6 border-t border-slate-200">
      <h2 className="font-serif text-2xl tracking-tight text-slate-900">
        Prepare your declaration file
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        <span className="tabular-nums">{int(includable.length)}</span> shipment
        {includable.length === 1 ? '' : 's'} in the file. {chunkLine}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={downloadCsv}
          className="bg-slate-900 text-white text-sm font-medium px-5 py-2.5 hover:bg-black focus:outline-none focus:ring-2 focus:ring-slate-400"
        >
          Download declaration CSV
        </button>
        <select
          value={settings.submitMethod}
          onChange={(e) => switchMethod(e.target.value as SubmitMethod)}
          className="border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:border-slate-500"
        >
          <option value="self">Self-file</option>
          <option value="broker">Filing through a broker</option>
          <option value="mixed">Mixed</option>
        </select>
        <button
          type="button"
          onClick={() => setOffsetOpen((v) => !v)}
          className="text-sm text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900"
        >
          {offsetOpen ? 'Hide' : 'Adjust'} estimate
        </button>
      </div>

      {offsetOpen && (
        <div className="mt-4 border border-slate-200 bg-stone-50 p-4 text-sm">
          <label className="block text-xs text-slate-500 mb-1">
            Outstanding CBP bills (USD)
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={settings.offsetAmount ?? ''}
            onChange={(e) =>
              onSettingsChange({
                ...settings,
                offsetAmount: e.target.value === '' ? undefined : Number(e.target.value),
              })
            }
            className="w-full max-w-xs border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:border-slate-500"
          />
          <p className="mt-2 text-xs text-slate-500">
            If you owe CBP anything, it's deducted before the deposit.
          </p>
        </div>
      )}

      <ul className="mt-8 border-t border-slate-200">
        <ChecklistItem
          checked={settings.achRefundEnrolled === true}
          onToggle={(v) =>
            onSettingsChange({ ...settings, achRefundEnrolled: v })
          }
        >
          Refund ACH enrolled in ACE.{' '}
          <a
            href={ACH_GUIDE_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 text-slate-800 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-800"
          >
            Enrollment guide
            <ExternalLink className="h-3 w-3" />
          </a>{' '}
          <span className="text-slate-500">
            — separate from the ACH you use to pay CBP.
          </span>
        </ChecklistItem>
        <ChecklistItem checked={profile.excludeEntries.length === 0} readOnly>
          {profile.excludeEntries.length === 0
            ? 'No corrections, protests, or filed drawbacks on these shipments.'
            : `${profile.excludeEntries.length} shipment${profile.excludeEntries.length === 1 ? '' : 's'} held out for corrections, protests, or filed drawbacks.`}
        </ChecklistItem>
      </ul>

      <p className="mt-4 text-xs text-slate-500">
        You submit the file to CBP through the ACE Portal. Nomi does not
        file for you.
      </p>
    </section>
  )
}

function ChecklistItem({
  checked,
  onToggle,
  readOnly,
  children,
}: {
  checked: boolean
  onToggle?: (next: boolean) => void
  readOnly?: boolean
  children: React.ReactNode
}) {
  return (
    <li className="flex items-start gap-3 py-3 border-b border-slate-100 text-sm text-slate-800">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onToggle && !readOnly && onToggle(e.target.checked)}
        disabled={readOnly}
        className="mt-0.5 h-4 w-4"
      />
      <span className="leading-relaxed">{children}</span>
    </li>
  )
}
