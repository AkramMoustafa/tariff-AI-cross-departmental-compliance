import { describe, it, expect } from 'vitest'
import { analyzeEntries, classify } from '../lib/analysis'
import type { EntryRecord } from '../types'

const TODAY = new Date('2026-09-15T00:00:00Z')

function shipment(over: Partial<EntryRecord> & { entryNumber: string }): EntryRecord {
  return {
    lines: [],
    ...over,
  }
}

describe('classify — fixed-rate countries', () => {
  it('CN 9903.01.24 at 20% of product value', () => {
    const s = classify(
      shipment({
        entryNumber: 'ABC11111111',
        country: 'CN',
        liquidationStatus: 'Not Liquidated',
        lines: [
          { hts: '9403.60.8081', country: 'CN', value: 10000, rate: 0.0725, duty: 725 },
          { hts: '9903.01.24', country: 'CN', value: 0, rate: 0.20, duty: 2000 },
        ],
      }),
      TODAY,
    )
    expect(s.refundable).toBeCloseTo(2000, 2) // 10000 * 0.20
    expect(s.phase).toBe('phase1')
  })

  it('CA switches from 25% to 35% on 2025-08-01', () => {
    const before = classify(
      shipment({
        entryNumber: 'ABC22222222',
        country: 'CA',
        entrySummaryDate: '2025-07-15',
        liquidationStatus: 'Not Liquidated',
        lines: [
          { hts: '4400.00.0000', value: 1000, rate: 0, duty: 0 },
          { hts: '9903.01.10', value: 0, rate: 0.25, duty: 250 },
        ],
      }),
      TODAY,
    )
    const after = classify(
      shipment({
        entryNumber: 'ABC33333333',
        country: 'CA',
        entrySummaryDate: '2025-08-01',
        liquidationStatus: 'Not Liquidated',
        lines: [
          { hts: '4400.00.0000', value: 1000, rate: 0, duty: 0 },
          { hts: '9903.01.10', value: 0, rate: 0.35, duty: 350 },
        ],
      }),
      TODAY,
    )
    expect(before.refundable).toBeCloseTo(250, 2)
    expect(after.refundable).toBeCloseTo(350, 2)
  })
})

describe('classify — conditional (framework)', () => {
  it('IT 9903.02.20 refunds the gap up to 15%', () => {
    const s = classify(
      shipment({
        entryNumber: 'DEF11111111',
        country: 'IT',
        liquidationStatus: 'Not Liquidated',
        lines: [
          // Line with 5% normal — gap = 10% × 1000 = 100
          { hts: '6203.42.4511', value: 1000, rate: 0.05, duty: 50 },
          // Line with 20% normal (already above ceiling) — gap = 0
          { hts: '6203.99.9999', value: 1000, rate: 0.20, duty: 200 },
          { hts: '9903.02.20', value: 0, rate: 0.15, duty: 150 },
        ],
      }),
      TODAY,
    )
    expect(s.refundable).toBeCloseTo(100, 2)
  })
})

describe('classify — exempt & decoy', () => {
  it('exempt 9903.01.26 excludes the shipment', () => {
    const s = classify(
      shipment({
        entryNumber: 'GHI11111111',
        country: 'CN',
        liquidationStatus: 'Not Liquidated',
        lines: [
          { hts: '9403.60.8081', value: 5000, rate: 0.05, duty: 250 },
          { hts: '9903.01.24', value: 0, rate: 0.20, duty: 1000 },
          { hts: '9903.01.26', value: 0, rate: 0, duty: 0 },
        ],
      }),
      TODAY,
    )
    expect(s.hasExempt).toBe(true)
    expect(s.refundable).toBe(0)
    expect(s.phase).toBe('excluded')
    expect(s.exclusions[0].code).toBe('EXEMPT_TARIFF')
  })

  it('Section 301 (9903.88) and 232 (9903.80) contribute nothing', () => {
    const s = classify(
      shipment({
        entryNumber: 'JKL11111111',
        country: 'CN',
        liquidationStatus: 'Not Liquidated',
        lines: [
          { hts: '9403.60.8081', value: 1000, rate: 0, duty: 0 },
          { hts: '9903.88.15', value: 0, rate: 0.25, duty: 250 }, // 301
          { hts: '9903.80.01', value: 0, rate: 0.25, duty: 250 }, // 232
          { hts: '9903.01.24', value: 0, rate: 0.20, duty: 200 },
        ],
      }),
      TODAY,
    )
    // Only the CN IEEPA line contributes: 1000 * 20% = 200
    expect(s.refundable).toBeCloseTo(200, 2)
  })
})

describe('classify — rejections', () => {
  it('entry type 23 → rejection + excluded', () => {
    const s = classify(
      shipment({
        entryNumber: 'ABC44444444',
        country: 'CN',
        entryType: '23',
        liquidationStatus: 'Not Liquidated',
        lines: [
          { hts: '9403.60.8081', value: 1000, rate: 0, duty: 0 },
          { hts: '9903.01.24', value: 0, rate: 0.20, duty: 200 },
        ],
      }),
      TODAY,
    )
    expect(s.rejections[0].code).toBe('TEMPORARY_IMPORT')
    expect(s.refundable).toBe(0)
    expect(s.phase).toBe('excluded')
  })

  it('nonzero value on a 9903 line → rejection', () => {
    const s = classify(
      shipment({
        entryNumber: 'ABC55555555',
        country: 'CN',
        liquidationStatus: 'Not Liquidated',
        lines: [
          { hts: '9403.60.8081', value: 1000, rate: 0, duty: 0 },
          { hts: '9903.01.24', value: 500, rate: 0.20, duty: 200 },
        ],
      }),
      TODAY,
    )
    expect(s.rejections[0].code).toBe('VALUE_ON_9903')
    expect(s.refundable).toBe(0)
    expect(s.phase).toBe('excluded')
  })
})

describe('classify — phase assignment', () => {
  const base = (over: Partial<EntryRecord> = {}): EntryRecord =>
    shipment({
      entryNumber: 'ABC66666666',
      country: 'CN',
      lines: [
        { hts: '9403.60.8081', value: 1000, rate: 0, duty: 0 },
        { hts: '9903.01.24', value: 0, rate: 0.20, duty: 200 },
      ],
      ...over,
    })

  it('Not Liquidated → phase1', () => {
    expect(classify(base({ liquidationStatus: 'Not Liquidated' }), TODAY).phase)
      .toBe('phase1')
  })

  it('Finally Liquidated within 80 days → phase1', () => {
    expect(
      classify(
        base({
          liquidationStatus: 'Finally Liquidated',
          liquidationDate: '2026-08-01',
        }),
        TODAY,
      ).phase,
    ).toBe('phase1')
  })

  it('Finally Liquidated older than 80 days → atRisk', () => {
    expect(
      classify(
        base({
          liquidationStatus: 'Finally Liquidated',
          liquidationDate: '2025-01-01',
        }),
        TODAY,
      ).phase,
    ).toBe('atRisk')
  })

  it('reconciliation-flagged → phase2', () => {
    expect(
      classify(
        base({
          liquidationStatus: 'Not Liquidated',
          reconciliationFlagged: true,
          entryType: '01',
        }),
        TODAY,
      ).phase,
    ).toBe('phase2')
  })

  it('suspended/extended/review → pending', () => {
    for (const status of ['Suspended', 'Extended', 'Under Review']) {
      expect(classify(base({ liquidationStatus: status }), TODAY).phase).toBe(
        'pending',
      )
    }
  })
})

describe('analyzeEntries — aggregation', () => {
  it('buckets and interest', () => {
    const a = analyzeEntries(
      [
        // 200 refundable, phase1
        {
          entryNumber: 'ABC11111111',
          country: 'CN',
          liquidationStatus: 'Not Liquidated',
          lines: [
            { hts: '9403.60.8081', value: 1000, rate: 0, duty: 0 },
            { hts: '9903.01.24', value: 0, rate: 0.20, duty: 200 },
          ],
        },
        // 500 refundable, atRisk (finally liquidated long ago)
        {
          entryNumber: 'ABC22222222',
          country: 'MX',
          liquidationStatus: 'Finally Liquidated',
          liquidationDate: '2024-01-01',
          lines: [
            { hts: '8471.30.0100', value: 2000, rate: 0, duty: 0 },
            { hts: '9903.01.01', value: 0, rate: 0.25, duty: 500 },
          ],
        },
      ],
      TODAY,
    )
    expect(a.buckets.phase1).toBeCloseTo(200)
    expect(a.buckets.atRisk).toBeCloseTo(500)
    expect(a.collectible).toBeCloseTo(200)
    expect(a.interest).toBeCloseTo(12) // 6% of 200
  })
})
