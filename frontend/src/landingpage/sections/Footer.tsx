const LINKEDIN_URL = "https://www.linkedin.com/company/nomiai-compliance";
const TWITTER_URL = "https://x.com/Nomi_Compliance?s=20";
const REDDIT_URL = "https://www.reddit.com/r/NomiAI_Compliance/";

export default function Footer() {
  return (
    <footer
      style={{
        borderTop: "1px solid var(--nomi-rule)",
        paddingTop: "4rem",
        paddingBottom: "3rem",
        background: "var(--nomi-paper)",
      }}
    >
      <div
        className="nomi-container"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "3rem",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <div style={{ maxWidth: "34rem" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: "1.1rem",
            }}
          >
            <span
              aria-hidden
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 26,
                height: 26,
                background: "var(--nomi-ink)",
                color: "#ffffff",
                fontFamily: "var(--nomi-font-sans)",
                fontSize: 13,
                fontWeight: 700,
                lineHeight: 1,
                borderRadius: "var(--nomi-radius-sm)",
                letterSpacing: "-0.02em",
              }}
            >
              N
            </span>
            <span
              style={{
                fontFamily: "var(--nomi-font-sans)",
                fontSize: "1.02rem",
                fontWeight: 650,
                letterSpacing: "-0.015em",
                color: "var(--nomi-ink)",
              }}
            >
              Nomi
            </span>
          </div>

          <p
            style={{
              fontSize: "1.02rem",
              lineHeight: 1.55,
              color: "var(--nomi-ink-secondary)",
              marginBottom: "1.5rem",
              fontWeight: 500,
            }}
          >
            Your AI employee for supply chain operations.
          </p>

          <p
            style={{
              fontSize: "0.8rem",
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
            gap: "0.7rem",
            fontSize: "0.9rem",
          }}
        >
          <span className="nomi-eyebrow" style={{ marginBottom: "0.5rem" }}>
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
            gap: "0.7rem",
            fontSize: "0.9rem",
          }}
        >
          <span className="nomi-eyebrow" style={{ marginBottom: "0.5rem" }}>
            Contact
          </span>
          <a href="mailto:sales@nomioc.com">sales@nomioc.com</a>
          <a href="/signin">Sign in</a>
          <a href="/pricing">Pricing</a>
        </div>
      </div>
    </footer>
  );
}
