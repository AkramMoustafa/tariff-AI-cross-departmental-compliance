import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import PoMockup from "./PoMockup";

type Props = {
  onBookDemo?: () => void;
  onWatchDemo?: () => void;
};

const fade = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
};

const COVERAGE = [
  "Purchase orders",
  "Supplier screening",
  "Tariff & duty rules",
  "Country risk",
];

export default function Hero({ onBookDemo }: Props) {
  const navigate = useNavigate();

  return (
    <section style={{ paddingTop: "10rem", paddingBottom: "6rem" }}>
      <div className="nomi-container">
        <motion.div
          {...fade}
          transition={{ duration: 0.55 }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "0.4rem 0.9rem 0.4rem 0.6rem",
            borderRadius: "var(--nomi-radius-pill)",
            background: "var(--nomi-accent-soft)",
            color: "var(--nomi-accent)",
            fontSize: "0.78rem",
            fontWeight: 600,
            letterSpacing: "0.02em",
            marginBottom: "1.75rem",
          }}
        >
          <span
            aria-hidden
            style={{
              display: "inline-block",
              width: 8,
              height: 8,
              borderRadius: "999px",
              background: "var(--nomi-accent)",
              boxShadow: "0 0 0 3px rgba(15, 107, 78, 0.18)",
            }}
          />
          Nomi — AI employee for supply chain ops
        </motion.div>

        <motion.h1
          {...fade}
          transition={{ duration: 0.65, delay: 0.05 }}
          style={{ maxWidth: "20ch", marginBottom: "1.5rem" }}
        >
          Your AI employee for{" "}
          <span style={{ color: "var(--nomi-accent)" }}>
            supply chain operations.
          </span>
        </motion.h1>

        <motion.p
          {...fade}
          transition={{ duration: 0.65, delay: 0.1 }}
          style={{
            maxWidth: "58ch",
            fontSize: "1.15rem",
            lineHeight: 1.6,
            color: "var(--nomi-ink-muted)",
            marginBottom: "2rem",
          }}
        >
          Nomi reads every purchase order, screens every supplier, and surfaces
          every tariff, sanctions, and country risk — before you commit. One AI
          employee, trained on the rules your team keeps missing.
        </motion.p>

        <motion.div
          {...fade}
          transition={{ duration: 0.65, delay: 0.15 }}
          style={{
            display: "flex",
            gap: "0.75rem",
            flexWrap: "wrap",
            marginBottom: "2.5rem",
          }}
        >
          <button
            className="nomi-btn-primary"
            type="button"
            onClick={() => navigate("/signin")}
          >
            Open the platform
          </button>
          <button
            className="nomi-btn-ghost"
            type="button"
            onClick={() => onBookDemo?.()}
          >
            Book a walkthrough
          </button>
        </motion.div>

        <motion.div
          {...fade}
          transition={{ duration: 0.65, delay: 0.2 }}
          style={{
            display: "flex",
            gap: "1.5rem",
            flexWrap: "wrap",
            alignItems: "center",
            paddingTop: "1.75rem",
            borderTop: "1px solid var(--nomi-rule)",
          }}
        >
          <span
            style={{
              fontSize: "0.72rem",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.12em",
              color: "var(--nomi-ink-faint)",
            }}
          >
            What Nomi watches
          </span>
          {COVERAGE.map((c) => (
            <span
              key={c}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontSize: "0.88rem",
                color: "var(--nomi-ink-secondary)",
                fontWeight: 500,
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
                }}
              />
              {c}
            </span>
          ))}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.25 }}
          style={{
            marginTop: "4rem",
            borderRadius: "var(--nomi-radius-lg)",
            overflow: "hidden",
            boxShadow: "var(--nomi-shadow-lg)",
            border: "1px solid var(--nomi-rule)",
          }}
        >
          <PoMockup />
        </motion.div>

        <div
          style={{
            marginTop: "1rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            fontSize: "0.78rem",
            color: "var(--nomi-ink-faint)",
          }}
        >
          <span>
            Sample PO · toggle origin to see Nomi re-price the duty in real time.
          </span>
          <span style={{ fontWeight: 500 }}>nomioc.com</span>
        </div>
      </div>
    </section>
  );
}
