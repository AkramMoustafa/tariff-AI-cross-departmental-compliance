import React, { useCallback, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, ChevronUp } from 'lucide-react'

interface Props {
  onFileSelected: (file: File) => void
}

export default function UploadStep({ onFileSelected }: Props) {
  const reduce = useReducedMotion()
  const [dragging, setDragging] = useState(false)
  const [howOpen, setHowOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      setDragging(false)
      const f = e.dataTransfer.files?.[0]
      if (f) onFileSelected(f)
    },
    [onFileSelected],
  )

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={reduce ? {} : { opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="text-xs text-slate-500 mb-3 mt-2">Start here</div>
      <h1
        className="font-serif text-slate-900 leading-[1.05] tracking-tight"
        style={{ fontSize: 'clamp(36px, 4.5vw, 56px)' }}
      >
        The refunds you're owed, from a file you already export.
      </h1>
      <p className="mt-5 text-slate-600 max-w-2xl">
        Drop an ES-003 export from the ACE Portal. We find the shipments
        that qualify, tell you what CBP will reject and why, and prepare
        the declaration file for you to submit.
      </p>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        className={[
          'mt-10 border p-10 cursor-pointer bg-stone-50 transition-colors',
          'motion-reduce:transition-none',
          dragging
            ? 'border-slate-900 bg-stone-100'
            : 'border-slate-200 hover:border-slate-500',
        ].join(' ')}
      >
        <div className="text-lg font-medium text-slate-900">
          Drop your ES-003 CSV here
        </div>
        <div className="mt-1 text-sm text-slate-500">
          Or click to browse. The file is parsed in your browser — nothing
          leaves this page.
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onFileSelected(f)
          }}
        />
      </div>

      <button
        type="button"
        onClick={() => setHowOpen((v) => !v)}
        className="mt-8 inline-flex items-center gap-2 text-sm text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900"
      >
        {howOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        Where does the ES-003 export come from?
      </button>

      {howOpen && (
        <ol className="mt-4 border border-slate-200 bg-stone-50 p-5 text-sm text-slate-700 list-decimal pl-9 space-y-1.5">
          <li>Sign in to the ACE Portal.</li>
          <li>Reports → Standard Reports → ES-003 Entry Summary List.</li>
          <li>Set the date range to cover the period you want to file for.</li>
          <li>Export as CSV, then drop it above.</li>
        </ol>
      )}
    </motion.div>
  )
}
