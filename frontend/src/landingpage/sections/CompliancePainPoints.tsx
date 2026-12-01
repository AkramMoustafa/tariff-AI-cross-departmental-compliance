import { motion } from "framer-motion";

const POINTS = [
  {
    numeral: "I",
    title: "The HS code was wrong.",
    body: "A misclassified line triggers the wrong duty rate. The surprise shows up at customs, not in procurement.",
  },
  {
    numeral: "II",
    title: "A Chapter 99 surcharge was missed.",
    body: "Section 301, Section 232, IEEPA. Each one adds 10 to 50 percent on top of the base duty. Spreadsheets miss them.",
  },
  {
    numeral: "III",
    title: "Freight and insurance were an afterthought.",
    body: "The invoice is not the landed cost. By the time the figures reconcile, the margin has already been given away.",
  },
];

export default function CompliancePainPoints() {
  return (
    <section style={{ paddingTop: "7rem", paddingBottom: "7rem" }}>
      <div className="nomi-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
          style={{ maxWidth: "40ch", marginBottom: "3.5rem" }}
        >
          <p className="nomi-eyebrow" style={{ marginBottom: "1rem" }}>
            Three ways the invoice lies
          </p>
          <h2>The duty on the PO is almost never what the invoice says.</h2>
        </motion.div>

        <hr className="nomi-rule" />

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 0,
          }}
        >
          {POINTS.map((p, i) => (
            <motion.article
              key={p.numeral}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.55, delay: i * 0.08 }}
              style={{
                padding: "2.5rem 2rem 2.5rem 0",
                borderRight:
                  i < POINTS.length - 1 ? "1px solid var(--nomi-rule)" : "none",
                marginLeft: i === 0 ? 0 : "2rem",
                marginRight: i < POINTS.length - 1 ? 0 : 0,
              }}
            >
              <div
                style={{
                  fontFamily: "var(--nomi-font-serif)",
                  fontStyle: "italic",
                  fontSize: "1.1rem",
                  color: "var(--nomi-accent)",
                  marginBottom: "1.25rem",
                }}
              >
                {p.numeral}.
              </div>
              <h3
                style={{
                  fontSize: "1.35rem",
                  lineHeight: 1.25,
                  marginBottom: "0.75rem",
                }}
              >
                {p.title}
              </h3>
              <p
                style={{
                  color: "var(--nomi-ink-muted)",
                  fontSize: "0.98rem",
                  lineHeight: 1.65,
                }}
              >
                {p.body}
              </p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
