import React, { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, Loader2 } from 'lucide-react'
import type { Analysis, DerivedFacts } from '../types'

interface Props {
  derived: DerivedFacts
  analysis: Analysis
  onDone: () => void
}

const int = (n: number) => new Intl.NumberFormat('en-US').format(n)

/**
 * Real numbers, staged reveal — the user sees us do the work.
 */
export default function AnalyzingStep({ derived, analysis, onDone }: Props) {
  const reduce = useReducedMotion()
  const brokerNames = derived.brokers.map((b) => b.filerCode).join(', ')
  const collectibleCount =
    analysis.counts.phase1 + analysis.counts.phase2 + analysis.counts.pending

  const messages: string[] = [
    `Reading ${int(derived.linesRead)} tariff lines`,
    derived.brokers.length > 0
      ? `Found ${derived.brokers.length} broker${derived.brokers.length === 1 ? '' : 's'}: ${brokerNames}`
      : 'No filer codes detected',
    `Matching ${int(derived.distinctHtsCount)} tariff codes`,
    'Checking liquidation status',
    `${int(collectibleCount)} shipment${collectibleCount === 1 ? '' : 's'} qualify for the refund`,
  ]

  const [visible, setVisible] = useState(0)
  useEffect(() => {
    if (visible >= messages.length) {
      const t = window.setTimeout(onDone, reduce ? 0 : 400)
      return () => window.clearTimeout(t)
    }
    const t = window.setTimeout(() => setVisible((v) => v + 1), reduce ? 0 : 520)
    return () => window.clearTimeout(t)
  }, [visible, messages.length, onDone, reduce])

  return (
    <div className="pt-8">
      <div className="text-xs text-slate-500 mb-2">Working</div>
      <h1 className="font-serif text-3xl tracking-tight text-slate-900">
        Reading your file.
      </h1>
      <ol className="mt-8">
        {messages.map((m, i) => {
          const shown = i < visible
          return (
            <motion.li
              key={m}
              initial={reduce ? false : { opacity: 0, y: 4 }}
              animate={shown ? { opacity: 1, y: 0 } : { opacity: 0.35, y: 0 }}
              transition={{ duration: 0.25 }}
              className="flex items-center gap-3 text-sm py-3 border-b border-slate-100"
            >
              <span className="text-xs text-slate-400 w-6 tabular-nums text-right">
                {String(i + 1).padStart(2, '0')}
              </span>
              {shown ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              ) : (
                <Loader2 className="h-4 w-4 text-slate-400 animate-spin motion-reduce:animate-none" />
              )}
              <span className={shown ? 'text-slate-900' : 'text-slate-500'}>
                {m}
              </span>
            </motion.li>
          )
        })}
      </ol>
    </div>
  )
}
