import { useState } from "react";

type Props = {
  scrolled?: boolean;
};

const NAV_ITEMS = [
  { label: "What it does", href: "#how" },
  { label: "Why it is different", href: "#why" },
  { label: "Pricing", href: "#pricing" },
];

function handleContactSales() {
  const subject = encodeURIComponent("Enterprise Plan Inquiry");
  const body = encodeURIComponent(
    `Hello Sales,\n\nI would like to learn more about NomiAI.\n\nCompany:\nTeam size:\nUse case:\n\nThanks,`,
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
            ? "rgba(247, 243, 236, 0.92)"
            : "var(--nomi-paper)",
          borderBottom: "1px solid var(--nomi-rule)",
          transition: "background-color 0.3s ease",
        }}
      >
        <div
          className="nomi-container"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            height: 64,
          }}
        >
          <a
            href="#"
            style={{
              display: "inline-flex",
              alignItems: "baseline",
              gap: 10,
              textDecoration: "none",
              borderBottom: "none",
            }}
          >
            <span
              aria-hidden
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 28,
                height: 28,
                background: "var(--nomi-ink)",
                color: "var(--nomi-paper)",
                fontFamily: "var(--nomi-font-serif)",
                fontSize: 15,
                lineHeight: 1,
              }}
            >
              N
            </span>
            <span
              style={{
                fontFamily: "var(--nomi-font-serif)",
                fontSize: "1.15rem",
                letterSpacing: "0.02em",
                color: "var(--nomi-ink)",
              }}
            >
              NomiAI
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
                    color: "var(--nomi-ink)",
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
                color: "var(--nomi-ink-muted)",
                padding: "0.4rem 0.75rem",
              }}
            >
              Sign in
            </a>
            <button
              className="nomi-btn-primary"
              type="button"
              onClick={handleContactSales}
              style={{ padding: "0.55rem 1rem", fontSize: "0.85rem" }}
            >
              Contact sales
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
              border: "1px solid var(--nomi-ink)",
              color: "var(--nomi-ink)",
              padding: "6px 10px",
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
                  padding: "0.6rem 0",
                  color: "var(--nomi-ink)",
                  fontSize: "0.95rem",
                }}
              >
                {it.label}
              </a>
            ))}
            <div
              style={{
                display: "flex",
                gap: "0.75rem",
                paddingTop: "0.75rem",
                borderTop: "1px solid var(--nomi-rule)",
                marginTop: "0.5rem",
              }}
            >
              <a href="/signin" className="nomi-btn-ghost" style={{ flex: 1 }}>
                Sign in
              </a>
              <button
                type="button"
                onClick={handleContactSales}
                className="nomi-btn-primary"
                style={{ flex: 1 }}
              >
                Contact sales
              </button>
            </div>
          </div>
        )}
      </nav>

      <style>{`
        @media (max-width: 820px) {
          .nomi-nav-links, .nomi-nav-actions { display: none !important; }
          .nomi-nav-burger { display: inline-flex !important; }
        }
      `}</style>
    </>
  );
}
