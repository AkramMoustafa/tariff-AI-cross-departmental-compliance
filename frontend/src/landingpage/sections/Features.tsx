import { motion } from "framer-motion";

const FEATURES = [
  {
    kicker: "Purchase orders",
    title: "PO review, line by line.",
    body: "Nomi reads every line, classifies the HS code with a confidence score, stacks the landed cost, and flags anything that needs a human. The whole review is one pass, not three handoffs.",
  },
  {
    kicker: "Suppliers",
    title: "Automatic supplier screening.",
    body: "Every supplier checked against the OFAC SDN list, country risk score, and your own concentration thresholds. Alerts when something changes — not just on onboarding.",
  },
  {
    kicker: "Tariffs",
    title: "The duty engine, resolved.",
    body: "Section 301, Section 232, Section 201, IEEPA, reciprocal tariffs — joined against HS, origin, and date. Not a hardcoded list. Nomi keeps up with USITC revisions so your team doesn't have to.",
  },
  {
    kicker: "Audit trail",
    title: "Citations on every number.",
    body: "Every duty rate, every risk flag, every classification carries a citation back to the HTS entry, SDN hit, or source PDF. Nomi shows its work — so your auditor doesn't have to ask for it.",
  },
];

export default function Features() {
  return (
    <section
      id="features"
      style={{ paddingTop: "7rem", paddingBottom: "7rem" }}
    >
      <div className="nomi-container">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.55 }}
          style={{ maxWidth: "50ch", marginBottom: "3.5rem" }}
        >
          <p className="nomi-eyebrow" style={{ marginBottom: "0.9rem" }}>
            What Nomi covers
          </p>
          <h2>One AI employee. Four surfaces your team already spends hours on.</h2>
        </motion.div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "1.25rem",
          }}
        >
          {FEATURES.map((f, i) => (
            <motion.article
              key={f.title}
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
                display: "flex",
                flexDirection: "column",
                gap: "0.9rem",
              }}
              whileHover={{ y: -2 }}
            >
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 600,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: "var(--nomi-accent)",
                }}
              >
                {f.kicker}
              </span>
              <h3
                style={{
                  fontSize: "1.3rem",
                  lineHeight: 1.25,
                  color: "var(--nomi-ink)",
                }}
              >
                {f.title}
              </h3>
              <p
                style={{
                  color: "var(--nomi-ink-muted)",
                  fontSize: "0.98rem",
                  lineHeight: 1.65,
                }}
              >
                {f.body}
              </p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
