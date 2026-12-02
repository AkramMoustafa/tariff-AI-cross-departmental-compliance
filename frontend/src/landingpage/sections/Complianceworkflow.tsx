import { motion } from "framer-motion";

const STEPS = [
  {
    n: "01",
    title: "Hand Nomi the PO.",
    body: "Upload a spreadsheet, forward a supplier email, or point Nomi at your ERP. Nomi extracts the lines, origin, quantities, and supplier in one pass.",
  },
  {
    n: "02",
    title: "Nomi runs the full review.",
    body: "HS classification with confidence scores. Landed cost with every Chapter 99 surcharge resolved. OFAC and country risk screened against the supplier. Every finding carries a citation.",
  },
  {
    n: "03",
    title: "You decide, Nomi documents.",
    body: "Approve, reroute, or escalate. Nomi logs the decision, the reasoning, and the evidence — audit-ready without anyone having to open a spreadsheet.",
  },
];

export default function ComplianceWorkflow() {
  return (
    <section
      id="how"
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
          style={{ maxWidth: "50ch", marginBottom: "4rem" }}
        >
          <p className="nomi-eyebrow" style={{ marginBottom: "0.9rem" }}>
            How Nomi works
          </p>
          <h2>Three steps from a PO to a defensible decision.</h2>
        </motion.div>

        <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {STEPS.map((s, i) => (
            <motion.li
              key={s.n}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              style={{
                display: "grid",
                gridTemplateColumns: "88px 1fr",
                gap: "clamp(1rem, 4vw, 2.5rem)",
                padding: "2.25rem 0",
                borderTop: "1px solid var(--nomi-rule)",
                borderBottom:
                  i === STEPS.length - 1
                    ? "1px solid var(--nomi-rule)"
                    : "none",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 44,
                    height: 44,
                    borderRadius: "var(--nomi-radius-md)",
                    background: "var(--nomi-ink)",
                    color: "#ffffff",
                    fontFamily: "var(--nomi-font-sans)",
                    fontSize: "0.95rem",
                    fontWeight: 650,
                    letterSpacing: "-0.01em",
                  }}
                >
                  {s.n}
                </span>
              </div>
              <div>
                <h3
                  style={{
                    fontSize: "1.5rem",
                    lineHeight: 1.22,
                    marginBottom: "0.7rem",
                    color: "var(--nomi-ink)",
                  }}
                >
                  {s.title}
                </h3>
                <p
                  style={{
                    color: "var(--nomi-ink-muted)",
                    fontSize: "1.02rem",
                    lineHeight: 1.65,
                    maxWidth: "62ch",
                  }}
                >
                  {s.body}
                </p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
