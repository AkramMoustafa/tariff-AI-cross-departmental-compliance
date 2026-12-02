import { useState } from "react";

type Props = {
  scrolled?: boolean;
};

const NAV_ITEMS = [
  { label: "How it works", href: "#how" },
  { label: "What Nomi covers", href: "#features" },
  { label: "Why Nomi", href: "#why" },
  { label: "Pricing", href: "/pricing" },
];

function handleContactSales() {
  const subject = encodeURIComponent("Nomi — Enterprise Inquiry");
  const body = encodeURIComponent(
    `Hi Nomi team,\n\nI'd like to learn more about putting Nomi to work on our supply chain.\n\nCompany:\nTeam size:\nUse case:\n\nThanks,`,
  );
  window.location.href = `mailto:sales@nomioc.com?subject=${subject}&body=${body}`;
}

export default function Navbar({ scrolled }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <nav
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 50,
          background: scrolled
            ? "rgba(255, 255, 255, 0.82)"
            : "rgba(255, 255, 255, 0.6)",
          backdropFilter: "saturate(180%) blur(14px)",
          WebkitBackdropFilter: "saturate(180%) blur(14px)",
          borderBottom: scrolled
            ? "1px solid var(--nomi-rule)"
            : "1px solid transparent",
          transition:
            "background-color 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease",
          boxShadow: scrolled ? "var(--nomi-shadow-sm)" : "none",
        }}
      >
        <div
          className="nomi-container"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            height: 68,
          }}
        >
          <a
            href="/"
            aria-label="Nomi — home"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              textDecoration: "none",
              color: "var(--nomi-ink)",
            }}
          >
            <span
              aria-hidden
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 30,
                height: 30,
                background: "var(--nomi-ink)",
                color: "#ffffff",
                fontFamily: "var(--nomi-font-sans)",
                fontSize: 14,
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
                fontSize: "1.05rem",
                fontWeight: 650,
                letterSpacing: "-0.015em",
                color: "var(--nomi-ink)",
              }}
            >
              Nomi
            </span>
          </a>

          <ul
            style={{
              display: "flex",
              gap: "2rem",
              listStyle: "none",
              margin: 0,
              padding: 0,
            }}
            className="nomi-nav-links"
          >
            {NAV_ITEMS.map((it) => (
              <li key={it.href}>
                <a
                  href={it.href}
                  style={{
                    fontSize: "0.9rem",
                    fontWeight: 500,
                    color: "var(--nomi-ink-muted)",
                    letterSpacing: 0,
                  }}
                >
                  {it.label}
                </a>
              </li>
            ))}
          </ul>

          <div
            style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}
            className="nomi-nav-actions"
          >
            <a
              href="/signin"
              style={{
                fontSize: "0.9rem",
                fontWeight: 500,
                color: "var(--nomi-ink-muted)",
                padding: "0.5rem 0.85rem",
              }}
            >
              Sign in
            </a>
            <button
              className="nomi-btn-primary"
              type="button"
              onClick={handleContactSales}
              style={{ padding: "0.55rem 1.05rem", fontSize: "0.88rem" }}
            >
              Book a walkthrough
            </button>
          </div>

          <button
            type="button"
            aria-label="Menu"
            onClick={() => setOpen((v) => !v)}
            className="nomi-nav-burger"
            style={{
              display: "none",
              background: "transparent",
              border: "1px solid var(--nomi-rule-strong)",
              color: "var(--nomi-ink)",
              padding: "6px 12px",
              borderRadius: "var(--nomi-radius-sm)",
              fontFamily: "var(--nomi-font-sans)",
              fontSize: "0.85rem",
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>

        {open && (
          <div
            style={{
              borderTop: "1px solid var(--nomi-rule)",
              padding: "1.25rem var(--nomi-gutter)",
              background: "var(--nomi-paper)",
            }}
          >
            {NAV_ITEMS.map((it) => (
              <a
                key={it.href}
                href={it.href}
                onClick={() => setOpen(false)}
                style={{
                  display: "block",
                  padding: "0.7rem 0",
                  color: "var(--nomi-ink)",
                  fontSize: "0.95rem",
                  fontWeight: 500,
                }}
              >
                {it.label}
              </a>
            ))}
            <div
              style={{
                display: "flex",
                gap: "0.75rem",
                paddingTop: "0.9rem",
                borderTop: "1px solid var(--nomi-rule)",
                marginTop: "0.5rem",
              }}
            >
              <a
                href="/signin"
                className="nomi-btn-ghost"
                style={{ flex: 1, textDecoration: "none" }}
              >
                Sign in
              </a>
              <button
                type="button"
                onClick={handleContactSales}
                className="nomi-btn-primary"
                style={{ flex: 1 }}
              >
                Book a walkthrough
              </button>
            </div>
          </div>
        )}
      </nav>

      <style>{`
        @media (max-width: 900px) {
          .nomi-nav-links, .nomi-nav-actions { display: none !important; }
          .nomi-nav-burger { display: inline-flex !important; }
        }
      `}</style>
    </>
  );
}
