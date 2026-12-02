import { motion } from "framer-motion";

const BEFORE = [
  "Spreadsheets for landed cost. Broker emails for Chapter 99. A sanctions screen once a quarter.",
  "One analyst holding the HS codes in their head. Risk flagged after the goods are already on the water.",
  "Audit prep that eats a week — rebuilding the paper trail from inboxes and shared drives.",
];

const AFTER = [
  "One AI employee that runs every lookup in a single pass, every time a PO moves.",
  "Classification, landed cost, supplier screen, and risk score — delivered before procurement commits.",
  "Every decision logged with the evidence. Audit prep that takes minutes, not weeks.",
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
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.55 }}
          style={{ maxWidth: "48ch", marginBottom: "3rem" }}
        >
          <p className="nomi-eyebrow" style={{ marginBottom: "0.9rem" }}>
            Why Nomi
          </p>
          <h2>Stop running the supply chain on spreadsheets and broker emails.</h2>
        </motion.div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "1.5rem",
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.5 }}
            style={{
              padding: "1.75rem",
              background: "var(--nomi-paper)",
              border: "1px solid var(--nomi-rule)",
              borderRadius: "var(--nomi-radius-lg)",
            }}
          >
            <h3
              style={{
                fontSize: "0.78rem",
                fontWeight: 600,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "var(--nomi-ink-faint)",
                marginBottom: "1.25rem",
              }}
            >
              Today
            </h3>
            <ul
              style={{
                listStyle: "none",
                padding: 0,
                margin: 0,
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
              }}
            >
              {BEFORE.map((b) => (
                <li
                  key={b}
                  style={{
                    display: "flex",
                    gap: "0.75rem",
                    fontSize: "0.98rem",
                    color: "var(--nomi-ink-muted)",
                    lineHeight: 1.6,
                  }}
                >
                  <span
                    aria-hidden
                    style={{
                      flex: "none",
                      marginTop: "0.5rem",
                      width: 14,
                      height: 1,
                      background: "var(--nomi-rule-strong)",
                    }}
                  />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.5, delay: 0.08 }}
            style={{
              padding: "1.75rem",
              background: "var(--nomi-paper)",
              border: "1px solid var(--nomi-ink)",
              borderRadius: "var(--nomi-radius-lg)",
              boxShadow: "var(--nomi-shadow-md)",
              position: "relative",
            }}
          >
            <h3
              style={{
                fontSize: "0.78rem",
                fontWeight: 600,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "var(--nomi-accent)",
                marginBottom: "1.25rem",
              }}
            >
              With Nomi
            </h3>
            <ul
              style={{
                listStyle: "none",
                padding: 0,
                margin: 0,
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
              }}
            >
              {AFTER.map((a) => (
                <li
                  key={a}
                  style={{
                    display: "flex",
                    gap: "0.75rem",
                    fontSize: "0.98rem",
                    color: "var(--nomi-ink)",
                    lineHeight: 1.6,
                  }}
                >
                  <span
                    aria-hidden
                    style={{
                      flex: "none",
                      marginTop: "0.35rem",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 18,
                      height: 18,
                      borderRadius: "999px",
                      background: "var(--nomi-accent-soft)",
                      color: "var(--nomi-accent)",
                    }}
                  >
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 10 10"
                      fill="none"
                      aria-hidden
                    >
                      <path
                        d="M1.5 5l2.5 2.5L8.5 2.5"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
