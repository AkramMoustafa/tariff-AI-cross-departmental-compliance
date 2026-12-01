const LINKEDIN_URL = "https://www.linkedin.com/company/nomiai-compliance";
const TWITTER_URL = "https://x.com/Nomi_Compliance?s=20";
const REDDIT_URL = "https://www.reddit.com/r/NomiAI_Compliance/";

export default function Footer() {
  return (
    <footer
      style={{
        borderTop: "1px solid var(--nomi-rule)",
        paddingTop: "3.5rem",
        paddingBottom: "3rem",
      }}
    >
      <div
        className="nomi-container"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "2.5rem",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <div style={{ maxWidth: "32rem" }}>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 10,
              marginBottom: "1rem",
            }}
          >
            <span
              aria-hidden
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 24,
                height: 24,
                background: "var(--nomi-ink)",
                color: "var(--nomi-paper)",
                fontFamily: "var(--nomi-font-serif)",
                fontSize: 13,
                lineHeight: 1,
              }}
            >
              N
            </span>
            <span
              style={{
                fontFamily: "var(--nomi-font-serif)",
                fontSize: "1.05rem",
                letterSpacing: "0.02em",
              }}
            >
              NomiAI
            </span>
          </div>

          <p
            style={{
              fontFamily: "var(--nomi-font-serif)",
              fontStyle: "italic",
              fontSize: "1.05rem",
              lineHeight: 1.5,
              color: "var(--nomi-ink-muted)",
              marginBottom: "1.25rem",
            }}
          >
            Know the landed cost before the PO is signed.
          </p>

          <p
            style={{
              fontSize: "0.82rem",
              color: "var(--nomi-ink-faint)",
            }}
          >
            © 2026 NomiAI LLC. All rights reserved.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.6rem",
            fontSize: "0.9rem",
          }}
        >
          <span
            className="nomi-eyebrow"
            style={{ marginBottom: "0.5rem" }}
          >
            Elsewhere
          </span>
          <a href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer">
            LinkedIn
          </a>
          <a href={TWITTER_URL} target="_blank" rel="noopener noreferrer">
            X / Twitter
          </a>
          <a href={REDDIT_URL} target="_blank" rel="noopener noreferrer">
            Reddit
          </a>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.6rem",
            fontSize: "0.9rem",
          }}
        >
          <span
            className="nomi-eyebrow"
            style={{ marginBottom: "0.5rem" }}
          >
            Contact
          </span>
          <a href="mailto:sales@nomioc.com">sales@nomioc.com</a>
          <a href="/signin">Sign in</a>
        </div>
      </div>
    </footer>
  );
}
