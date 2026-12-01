// Upload-first analyze flow. Route: /analyze
// Continues the app's dashboard chrome (sidebar + layout wrap in App.tsx).

import React, { useCallback, useMemo, useState } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { AlertTriangle } from 'lucide-react'
import UploadStep from './components/UploadStep'
import AnalyzingStep from './components/AnalyzingStep'
import RecoverySummary from './components/results/RecoverySummary'
import DerivedFactsPanel from './components/results/DerivedFactsPanel'
import RejectionsPanel from './components/results/RejectionsPanel'
import ExclusionList from './components/results/ExclusionList'
import OnHoldStep from './components/results/OnHoldStep'
import DownloadPanel from './components/results/DownloadPanel'
import { parseCsv, toTable } from './lib/csv'
import { loadEntriesFromTable } from './lib/entryLoader'
import { deriveFromEntries } from './lib/derive'
import { analyzeEntries } from './lib/analysis'
import { assembleProfile } from './lib/profile'
import type {
  AnalysisSettings,
  EntryRecord,
  OnHoldSelection,
} from './types'

type Stage = 'upload' | 'analyzing' | 'results'

const DEFAULT_SETTINGS: AnalysisSettings = { submitMethod: 'self' }

export default function AnalyzeFlow() {
  const reduce = useReducedMotion()

  const [stage, setStage] = useState<Stage>('upload')
  const [entries, setEntries] = useState<EntryRecord[]>([])
  const [linesRead, setLinesRead] = useState<number>(0)
  const [error, setError] = useState<string | null>(null)
  const [selections, setSelections] = useState<OnHoldSelection[]>([])
  const [settings, setSettings] = useState<AnalysisSettings>(DEFAULT_SETTINGS)

  const derived = useMemo(
    () => deriveFromEntries(entries, linesRead),
    [entries, linesRead],
  )
  const analysis = useMemo(() => analyzeEntries(entries), [entries])

  const clientId = useMemo(
    () => `client-${Math.random().toString(36).slice(2, 8)}`,
    [],
  )

  const profile = useMemo(
    () =>
      assembleProfile({
        clientId,
        entries,
        derived,
        analysis,
        onHold: selections,
        settings,
      }),
    [clientId, entries, derived, analysis, selections, settings],
  )

  const handleFile = useCallback(async (file: File) => {
    setError(null)
    try {
      const text = await file.text()
      const rows = parseCsv(text)
      const table = toTable(rows)
      const { entries: loaded, linesRead: n, skipped } = loadEntriesFromTable(table)
      if (loaded.length === 0) {
        setError(
          `No usable shipments found${
            skipped ? ` (${skipped} row${skipped === 1 ? '' : 's'} skipped)` : ''
          }. Check that your file has an "Entry Summary Number" column.`,
        )
        return
      }
      setEntries(loaded)
      setLinesRead(n)
      setStage('analyzing')
    } catch {
      setError('That file could not be read.')
    }
  }, [])

  const restart = useCallback(() => {
    setStage('upload')
    setEntries([])
    setLinesRead(0)
    setSelections([])
    setSettings(DEFAULT_SETTINGS)
    setError(null)
  }, [])

  const scrollToDownload = useCallback(() => {
    const el = document.getElementById('download-panel')
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200">
        <div className="mx-auto max-w-4xl px-6 py-5 flex items-baseline justify-between">
          <div>
            <div className="font-serif text-xl tracking-tight text-slate-900">
              Nomi<span className="text-emerald-700">.</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              IEEPA refund analyzer
            </div>
          </div>
          <StageCrumbs stage={stage} />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        {error && (
          <div className="mb-6 flex items-start gap-2 border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {stage === 'upload' && (
            <motion.div
              key="upload"
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={reduce ? {} : { opacity: 1, y: 0 }}
              exit={reduce ? {} : { opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
            >
              <UploadStep onFileSelected={handleFile} />
            </motion.div>
          )}

          {stage === 'analyzing' && (
            <motion.div
              key="analyzing"
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={reduce ? {} : { opacity: 1, y: 0 }}
              exit={reduce ? {} : { opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
            >
              <AnalyzingStep
                derived={derived}
                analysis={analysis}
                onDone={() => setStage('results')}
              />
            </motion.div>
          )}

          {stage === 'results' && (
            <motion.div
              key="results"
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={reduce ? {} : { opacity: 1, y: 0 }}
              exit={reduce ? {} : { opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
            >
              <RecoverySummary analysis={analysis} />
              <DerivedFactsPanel derived={derived} />
              <ExclusionList shipments={analysis.shipments} />
              <RejectionsPanel shipments={analysis.shipments} />
              <OnHoldStep
                entries={entries}
                selections={selections}
                onChange={setSelections}
                onConfirmNothing={scrollToDownload}
              />
              <DownloadPanel
                entries={entries}
                shipments={analysis.shipments}
                settings={settings}
                onSettingsChange={setSettings}
                profile={profile}
              />
              <div className="mt-10 pt-4 border-t border-slate-100 flex justify-between items-center">
                <button
                  type="button"
                  onClick={restart}
                  className="text-xs text-slate-500 hover:text-slate-900 underline decoration-slate-300 underline-offset-4"
                >
                  Start over with a different file
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  )
}

function StageCrumbs({ stage }: { stage: Stage }) {
  const order: Stage[] = ['upload', 'analyzing', 'results']
  const idx = order.indexOf(stage)
  const items: Array<[Stage, string]> = [
    ['upload', '1  Upload'],
    ['analyzing', '2  Analyze'],
    ['results', '3  Prepare'],
  ]
  return (
    <div className="text-xs text-slate-500 flex gap-5">
      {items.map(([k, label], i) => {
        const active = k === stage
        const past = i < idx
        return (
          <span
            key={k}
            className={
              active ? 'text-slate-900 font-medium' : past ? 'text-slate-600' : 'text-slate-400'
            }
          >
            {label}
          </span>
        )
      })}
    </div>
  )
}
