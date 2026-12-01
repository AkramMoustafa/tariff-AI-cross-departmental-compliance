import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import PoMockup from "./PoMockup";

type Props = {
  onBookDemo?: () => void;
  onWatchDemo?: () => void;
};

const fade = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
};

export default function Hero({ onBookDemo }: Props) {
  const navigate = useNavigate();

  return (
    <section style={{ paddingTop: "9rem", paddingBottom: "6rem" }}>
      <div className="nomi-container">
        <motion.p
          {...fade}
          transition={{ duration: 0.6 }}
          className="nomi-eyebrow"
          style={{ marginBottom: "1.75rem" }}
        >
          Landed cost · Volume I · Issue 1
        </motion.p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr)",
            gap: "3rem",
            alignItems: "start",
          }}
        >
          <motion.h1
            {...fade}
            transition={{ duration: 0.65, delay: 0.05 }}
            style={{ maxWidth: "22ch" }}
          >
            Know the real cost of a purchase order{" "}
            <em style={{ color: "var(--nomi-accent)", fontStyle: "italic" }}>
              before
            </em>{" "}
            it is signed.
          </motion.h1>

          <motion.p
            {...fade}
            transition={{ duration: 0.65, delay: 0.1 }}
            style={{
              maxWidth: "52ch",
              fontSize: "1.125rem",
              lineHeight: 1.65,
              color: "var(--nomi-ink-muted)",
            }}
          >
            NomiAI classifies HS codes and resolves every Chapter 99 surcharge —
            Section 301, Section 232, IEEPA, reciprocal tariffs — then returns a
            single landed-cost figure your procurement team can approve against.
          </motion.p>

          <motion.div
            {...fade}
            transition={{ duration: 0.65, delay: 0.15 }}
            style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}
          >
            <button
              className="nomi-btn-primary"
              type="button"
              onClick={() => navigate("/signin")}
            >
              Open the calculator
            </button>
            <button
              className="nomi-btn-ghost"
              type="button"
              onClick={() => onBookDemo?.()}
            >
              Book a walkthrough
            </button>
          </motion.div>
        </div>

        {/* Visual hero: product mockup */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          style={{ marginTop: "4.5rem" }}
        >
          <PoMockup />
        </motion.div>

        {/* Hairline caption */}
        <div
          style={{
            marginTop: "1rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            fontSize: "0.78rem",
            color: "var(--nomi-ink-muted)",
          }}
        >
          <span>
            Figure 1&nbsp;·&nbsp;Sample PO · toggle origin to see duty shift in
            real time.
          </span>
          <span
            style={{
              fontFamily: "var(--nomi-font-serif)",
              fontStyle: "italic",
            }}
          >
            nomioc.com
          </span>
        </div>
      </div>
    </section>
  );
}
