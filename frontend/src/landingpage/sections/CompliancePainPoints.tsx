import { motion } from "framer-motion";

const POINTS = [
  {
    kicker: "01",
    title: "The HS code was wrong.",
    body: "A misclassified line triggers the wrong duty rate. The surprise shows up at customs, not in procurement.",
  },
  {
    kicker: "02",
    title: "A supplier slipped through the screen.",
    body: "OFAC additions, country risk shifts, and ownership changes move constantly. Static spreadsheets miss them until the shipment is already on the water.",
  },
  {
    kicker: "03",
    title: "A Chapter 99 surcharge was missed.",
    body: "Section 301, Section 232, IEEPA, reciprocal tariffs — each stacks 10–50% on top of the base duty. Spreadsheets forget half of them.",
  },
];

export default function CompliancePainPoints() {
  return (
    <section style={{ paddingTop: "7rem", paddingBottom: "7rem" }}>
      <div className="nomi-container">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.55 }}
          style={{ maxWidth: "46ch", marginBottom: "3.5rem" }}
        >
          <p className="nomi-eyebrow" style={{ marginBottom: "0.9rem" }}>
            What slips through today
          </p>
          <h2>Three ways the PO you signed isn't the one that lands.</h2>
        </motion.div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "1.25rem",
          }}
        >
          {POINTS.map((p, i) => (
            <motion.article
              key={p.kicker}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: i * 0.06 }}
              style={{
                padding: "1.75rem",
                background: "var(--nomi-paper)",
                border: "1px solid var(--nomi-rule)",
                borderRadius: "var(--nomi-radius-lg)",
                boxShadow: "var(--nomi-shadow-sm)",
                transition: "border-color 0.2s ease, box-shadow 0.2s ease",
              }}
              whileHover={{ y: -2 }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 36,
                  height: 36,
                  borderRadius: "var(--nomi-radius-sm)",
                  background: "var(--nomi-accent-soft)",
                  color: "var(--nomi-accent)",
                  fontFamily: "var(--nomi-font-sans)",
                  fontSize: "0.85rem",
                  fontWeight: 650,
                  letterSpacing: "0.02em",
                  marginBottom: "1.25rem",
                }}
              >
                {p.kicker}
              </div>
              <h3
                style={{
                  fontSize: "1.2rem",
                  lineHeight: 1.3,
                  marginBottom: "0.6rem",
                  color: "var(--nomi-ink)",
                }}
              >
                {p.title}
              </h3>
              <p
                style={{
                  color: "var(--nomi-ink-muted)",
                  fontSize: "0.95rem",
                  lineHeight: 1.6,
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
