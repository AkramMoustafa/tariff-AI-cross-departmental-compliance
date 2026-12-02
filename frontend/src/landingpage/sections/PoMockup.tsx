import { useEffect, useReducer, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

type Origin = "CN" | "VN";

type Line = {
  hs: string;
  description: string;
  qty: number;
  unitUsd: number;
  base: number; // percent
  // Section 301 by origin
  s301: Record<Origin, number>;
};

const LINES: Line[] = [
  {
    hs: "8471.30.01",
    description: "Portable automatic data-processing machines",
    qty: 420,
    unitUsd: 612,
    base: 0,
    s301: { CN: 7.5, VN: 0 },
  },
  {
    hs: "8544.42.90",
    description: "Insulated cable, fitted with connectors",
    qty: 1800,
    unitUsd: 11.4,
    base: 2.6,
    s301: { CN: 25, VN: 0 },
  },
  {
    hs: "9403.30.80",
    description: "Wooden office furniture, assembled",
    qty: 86,
    unitUsd: 318,
    base: 0,
    s301: { CN: 25, VN: 0 },
  },
];

const fmtUsd = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

const fmtPct = (n: number) =>
  n === 0 ? "—" : `${n.toFixed(1).replace(/\.0$/, "")}%`;

function riskFor(line: Line, origin: Origin): "LOW" | "MEDIUM" | "HIGH" {
  const total = line.base + line.s301[origin];
  if (total >= 20) return "HIGH";
  if (total >= 5) return "MEDIUM";
  return "LOW";
}

function AnimatedNumber({
  value,
  format,
}: {
  value: number;
  format: (n: number) => string;
}) {
  const reduced = useReducedMotion();
  const [displayed, setDisplayed] = useState(value);

  useEffect(() => {
    if (reduced) {
      setDisplayed(value);
      return;
    }
    const start = displayed;
    const delta = value - start;
    if (delta === 0) return;
    const duration = 450;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayed(start + delta * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduced]);

  return <span>{format(displayed)}</span>;
}

function RiskPill({ level }: { level: "LOW" | "MEDIUM" | "HIGH" }) {
  const map = {
    LOW: {
      bg: "var(--nomi-risk-low-bg)",
      fg: "var(--nomi-risk-low)",
      label: "Low",
    },
    MEDIUM: {
      bg: "var(--nomi-risk-medium-bg)",
      fg: "var(--nomi-risk-medium)",
      label: "Medium",
    },
    HIGH: {
      bg: "var(--nomi-risk-high-bg)",
      fg: "var(--nomi-risk-high)",
      label: "High",
    },
  }[level];
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 10px",
        fontSize: "0.7rem",
        fontWeight: 500,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        background: map.bg,
        color: map.fg,
      }}
    >
      {map.label}
    </span>
  );
}

export default function PoMockup() {
  const [origin, toggle] = useReducer<(s: Origin) => Origin>(
    (s) => (s === "CN" ? "VN" : "CN"),
    "CN",
  );

  const rows = LINES.map((l) => {
    const extended = l.qty * l.unitUsd;
    const dutyPct = l.base + l.s301[origin];
    const duty = extended * (dutyPct / 100);
    return { line: l, extended, dutyPct, duty, landed: extended + duty };
  });

  const totals = rows.reduce(
    (acc, r) => ({
      extended: acc.extended + r.extended,
      duty: acc.duty + r.duty,
      landed: acc.landed + r.landed,
    }),
    { extended: 0, duty: 0, landed: 0 },
  );

  const invoiceVsLanded = totals.landed - totals.extended;
  const invoiceDelta = (invoiceVsLanded / totals.extended) * 100;

  return (
    <figure
      aria-label="Nomi PO review screen"
      style={{
        background: "var(--nomi-paper)",
        margin: 0,
      }}
    >
      {/* Chrome strip */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 20px",
          borderBottom: "1px solid var(--nomi-rule)",
          fontSize: "0.78rem",
          letterSpacing: "0.06em",
          color: "var(--nomi-ink-faint)",
          textTransform: "uppercase",
          fontWeight: 600,
        }}
      >
        <span
          style={{
            fontSize: "0.9rem",
            textTransform: "none",
            letterSpacing: "-0.01em",
            color: "var(--nomi-ink)",
            fontWeight: 600,
          }}
        >
          PO&nbsp;·&nbsp;2026&#8211;0487
        </span>
        <span>3 lines · preview</span>
      </header>

      {/* What-if toggle */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "18px 20px",
          borderBottom: "1px solid var(--nomi-rule)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span
            style={{
              fontSize: "0.72rem",
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "var(--nomi-ink-faint)",
              fontWeight: 600,
            }}
          >
            What if origin were
          </span>
          <span
            style={{
              fontSize: "1.2rem",
              fontWeight: 650,
              letterSpacing: "-0.02em",
              color: "var(--nomi-ink)",
            }}
          >
            {origin === "CN" ? "China → Vietnam" : "Vietnam → China"}
          </span>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={origin === "VN"}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "6px 12px",
            background: "var(--nomi-paper-alt)",
            border: "1px solid var(--nomi-rule-strong)",
            color: "var(--nomi-ink)",
            fontFamily: "var(--nomi-font-sans)",
            fontSize: "0.85rem",
            fontWeight: 600,
            borderRadius: "var(--nomi-radius-sm)",
            cursor: "pointer",
          }}
        >
          <span
            aria-hidden
            style={{
              display: "inline-block",
              width: 36,
              height: 18,
              position: "relative",
              background: "#ffffff",
              border: "1px solid var(--nomi-rule-strong)",
              borderRadius: "999px",
            }}
          >
            <motion.span
              layout
              transition={{ type: "spring", stiffness: 500, damping: 32 }}
              style={{
                position: "absolute",
                top: 1,
                left: origin === "CN" ? 1 : 19,
                width: 14,
                height: 14,
                background: "var(--nomi-accent)",
                borderRadius: "999px",
              }}
            />
          </span>
          {origin}
        </button>
      </div>

      {/* Table */}
      <div style={{ padding: "0 20px" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: "0.86rem",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <thead>
            <tr
              style={{
                textAlign: "left",
                color: "var(--nomi-ink-muted)",
                fontWeight: 500,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                fontSize: "0.68rem",
              }}
            >
              <th style={{ padding: "14px 0 10px", width: "22%" }}>HS</th>
              <th style={{ padding: "14px 0 10px" }}>Item</th>
              <th style={{ padding: "14px 0 10px", textAlign: "right" }}>Base</th>
              <th style={{ padding: "14px 0 10px", textAlign: "right" }}>§301</th>
              <th style={{ padding: "14px 0 10px", textAlign: "right" }}>Landed</th>
              <th style={{ padding: "14px 0 10px", textAlign: "right" }}>Risk</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={r.line.hs}
                style={{
                  borderTop:
                    i === 0 ? "1px solid var(--nomi-rule)" : "1px solid var(--nomi-rule)",
                }}
              >
                <td
                  style={{
                    padding: "14px 0",
                    fontFamily: "var(--nomi-font-mono)",
                    fontSize: "0.82rem",
                    color: "var(--nomi-ink)",
                  }}
                >
                  {r.line.hs}
                </td>
                <td style={{ padding: "14px 0", color: "var(--nomi-ink-muted)" }}>
                  {r.line.description}
                </td>
                <td style={{ padding: "14px 0", textAlign: "right" }}>
                  {fmtPct(r.line.base)}
                </td>
                <td style={{ padding: "14px 0", textAlign: "right" }}>
                  <motion.span
                    key={`s301-${origin}-${r.line.hs}`}
                    initial={{ opacity: 0.4 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.35 }}
                  >
                    {fmtPct(r.line.s301[origin])}
                  </motion.span>
                </td>
                <td style={{ padding: "14px 0", textAlign: "right" }}>
                  <AnimatedNumber value={r.landed} format={fmtUsd} />
                </td>
                <td style={{ padding: "14px 0", textAlign: "right" }}>
                  <RiskPill level={riskFor(r.line, origin)} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ borderTop: "1px solid var(--nomi-ink)" }}>
              <td
                colSpan={4}
                style={{
                  padding: "16px 0 10px",
                  fontSize: "0.72rem",
                  textTransform: "uppercase",
                  letterSpacing: "0.12em",
                  color: "var(--nomi-ink-faint)",
                  fontWeight: 600,
                }}
              >
                Landed total
              </td>
              <td
                style={{
                  padding: "16px 0 10px",
                  textAlign: "right",
                  fontSize: "1.25rem",
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                  color: "var(--nomi-ink)",
                }}
              >
                <AnimatedNumber value={totals.landed} format={fmtUsd} />
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <footer
        style={{
          padding: "14px 20px",
          borderTop: "1px solid var(--nomi-rule)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          fontSize: "0.82rem",
          color: "var(--nomi-ink-muted)",
        }}
      >
        <span>
          Invoice vs. landed{" "}
          <span style={{ color: "var(--nomi-ink)", fontWeight: 600 }}>
            <AnimatedNumber value={invoiceVsLanded} format={fmtUsd} />
          </span>{" "}
          (<AnimatedNumber value={invoiceDelta} format={(n) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`} />)
        </span>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            color: "var(--nomi-accent)",
            fontWeight: 600,
          }}
        >
          <span
            aria-hidden
            style={{
              width: 6,
              height: 6,
              borderRadius: "999px",
              background: "var(--nomi-accent)",
              display: "inline-block",
              boxShadow: "0 0 0 3px rgba(15, 107, 78, 0.18)",
            }}
          />
          Live calculation
        </span>
      </footer>
    </figure>
  );
}
