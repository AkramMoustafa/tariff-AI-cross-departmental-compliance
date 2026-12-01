import { motion } from "framer-motion";

const STEPS = [
  {
    n: "01",
    title: "Describe the line.",
    body: "Paste a description, upload a spreadsheet, or wire the API to your ERP. Origin, quantity, and value in seconds.",
  },
  {
    n: "02",
    title: "Classify the HS code.",
    body: "An AI classifier suggests the HS code with a confidence score. The user confirms or overrides before the duty calc runs.",
  },
  {
    n: "03",
    title: "Return a landed cost.",
    body: "Base duty, every applicable Chapter 99 surcharge, freight, insurance, and CBP fees — itemised, auditable, exportable.",
  },
];

export default function ComplianceWorkflow() {
  return (
    <section id="how" style={{ paddingTop: "7rem", paddingBottom: "7rem", background: "var(--nomi-paper-alt)", borderTop: "1px solid var(--nomi-rule)", borderBottom: "1px solid var(--nomi-rule)" }}>
      <div className="nomi-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
          style={{ maxWidth: "48ch", marginBottom: "4rem" }}
        >
          <p className="nomi-eyebrow" style={{ marginBottom: "1rem" }}>
            How it works
          </p>
          <h2>Three steps from a line item to a defensible number.</h2>
        </motion.div>

        <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {STEPS.map((s, i) => (
            <motion.li
              key={s.n}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.55, delay: i * 0.08 }}
              style={{
                display: "grid",
                gridTemplateColumns: "120px 1fr",
                gap: "clamp(1rem, 4vw, 3rem)",
                padding: "2.25rem 0",
                borderTop: "1px solid var(--nomi-rule)",
                borderBottom:
                  i === STEPS.length - 1 ? "1px solid var(--nomi-rule)" : "none",
              }}
            >
              <div
                style={{
                  fontFamily: "var(--nomi-font-serif)",
                  fontSize: "2.5rem",
                  lineHeight: 1,
                  color: "var(--nomi-ink-faint)",
                }}
              >
                {s.n}
              </div>
              <div>
                <h3
                  style={{
                    fontSize: "1.55rem",
                    lineHeight: 1.2,
                    marginBottom: "0.6rem",
                  }}
                >
                  {s.title}
                </h3>
                <p
                  style={{
                    color: "var(--nomi-ink-muted)",
                    fontSize: "1rem",
                    lineHeight: 1.65,
                    maxWidth: "60ch",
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
