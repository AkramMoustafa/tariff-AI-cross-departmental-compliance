import { motion } from "framer-motion";

const FEATURES = [
  {
    title: "Every Chapter 99 surcharge, resolved.",
    body: "Section 301, Section 232, Section 201, IEEPA, reciprocal tariffs. The engine joins every applicable provision against the HS code, origin, and date — not a hardcoded list.",
  },
  {
    title: "Confidence-scored classification.",
    body: "The classifier returns an HS code with a confidence score and the reasoning. Low confidence is surfaced for human review, not silently committed.",
  },
  {
    title: "A single defensible number.",
    body: "Base duty, every surcharge, freight, insurance, and CBP fees stacked into one landed cost. Every line carries citations back to the HTS and the source PDF.",
  },
  {
    title: "Point-in-time correctness.",
    body: "USITC revises Chapter 99 several times a year. Historical POs stay valued against the duty rules that were in force on the date they were entered.",
  },
];

export default function Features() {
  return (
    <section id="features" style={{ paddingTop: "7rem", paddingBottom: "7rem" }}>
      <div className="nomi-container">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
          style={{ maxWidth: "48ch", marginBottom: "4rem" }}
        >
          <p className="nomi-eyebrow" style={{ marginBottom: "1rem" }}>
            What is inside
          </p>
          <h2>Landed-cost accuracy, by construction.</h2>
        </motion.div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 0,
            borderTop: "1px solid var(--nomi-rule)",
          }}
        >
          {FEATURES.map((f, i) => (
            <motion.article
              key={f.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.55, delay: i * 0.06 }}
              style={{
                padding: "2.5rem 2rem 2.5rem 0",
                borderBottom: "1px solid var(--nomi-rule)",
                borderRight:
                  (i + 1) % 2 === 0 ? "none" : "1px solid var(--nomi-rule)",
                paddingLeft: (i + 1) % 2 === 0 ? "2rem" : 0,
              }}
            >
              <h3
                style={{
                  fontSize: "1.4rem",
                  lineHeight: 1.25,
                  marginBottom: "0.75rem",
                }}
              >
                {f.title}
              </h3>
              <p
                style={{
                  color: "var(--nomi-ink-muted)",
                  fontSize: "0.98rem",
                  lineHeight: 1.65,
                  maxWidth: "52ch",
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
