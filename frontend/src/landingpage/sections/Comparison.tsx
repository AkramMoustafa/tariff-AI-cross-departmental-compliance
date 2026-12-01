import { motion } from "framer-motion";

const BEFORE = [
  "Spreadsheets, broker emails, and a prayer at customs.",
  "Chapter 99 lookups done by hand against an 800-page USITC PDF.",
  "The real duty surfaces at liquidation. Margin is already gone.",
];

const AFTER = [
  "One queryable engine, every applicable surcharge in a single pass.",
  "The 800-page PDF ingested, versioned, and joined on HS code.",
  "The real duty surfaces before the PO is signed. Margin is defensible.",
];

export default function Comparison() {
  return (
    <section
      id="why"
      style={{
        paddingTop: "7rem",
        paddingBottom: "7rem",
        background: "var(--nomi-paper-alt)",
        borderTop: "1px solid var(--nomi-rule)",
        borderBottom: "1px solid var(--nomi-rule)",
      }}
    >
      <div className="nomi-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
          style={{ maxWidth: "48ch", marginBottom: "3rem" }}
        >
          <p className="nomi-eyebrow" style={{ marginBottom: "1rem" }}>
            Why it is different
          </p>
          <h2>Stop estimating the duty.</h2>
        </motion.div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "clamp(1.5rem, 4vw, 4rem)",
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.55 }}
          >
            <h3
              style={{
                fontFamily: "var(--nomi-font-serif)",
                fontStyle: "italic",
                fontSize: "1rem",
                letterSpacing: "0.02em",
                color: "var(--nomi-ink-muted)",
                marginBottom: "1.25rem",
              }}
            >
              Before
            </h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {BEFORE.map((b, i) => (
                <li
                  key={b}
                  style={{
                    padding: "1rem 0",
                    borderTop:
                      i === 0 ? "1px solid var(--nomi-rule)" : "1px solid var(--nomi-rule)",
                    borderBottom:
                      i === BEFORE.length - 1 ? "1px solid var(--nomi-rule)" : "none",
                    fontSize: "1rem",
                    color: "var(--nomi-ink-muted)",
                    lineHeight: 1.6,
                  }}
                >
                  {b}
                </li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.55, delay: 0.1 }}
          >
            <h3
              style={{
                fontFamily: "var(--nomi-font-serif)",
                fontStyle: "italic",
                fontSize: "1rem",
                letterSpacing: "0.02em",
                color: "var(--nomi-accent)",
                marginBottom: "1.25rem",
              }}
            >
              With NomiAI
            </h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {AFTER.map((a, i) => (
                <li
                  key={a}
                  style={{
                    padding: "1rem 0",
                    borderTop:
                      i === 0 ? "1px solid var(--nomi-rule-strong)" : "1px solid var(--nomi-rule)",
                    borderBottom:
                      i === AFTER.length - 1 ? "1px solid var(--nomi-rule-strong)" : "none",
                    fontSize: "1rem",
                    color: "var(--nomi-ink)",
                    lineHeight: 1.6,
                  }}
                >
                  {a}
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
