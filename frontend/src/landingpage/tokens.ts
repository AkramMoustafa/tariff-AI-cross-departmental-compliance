// Design tokens for the landing page.
// Change a value here and it propagates everywhere.
// Risk colors live only in the product mockup so they keep their meaning.

export const tokens = {
  color: {
    paper: "#F7F3EC",
    paperAlt: "#FFFFFF",
    ink: "#141414",
    inkMuted: "#5E5A50",
    inkFaint: "#9A9385",
    rule: "#D7D0C2",
    ruleStrong: "#B8AF9C",
    accent: "#1A4A3C",
    accentHover: "#133629",
    accentFaint: "rgba(26, 74, 60, 0.08)",

    risk: {
      low: "#2F8F5F",
      lowBg: "rgba(47, 143, 95, 0.1)",
      medium: "#B8862B",
      mediumBg: "rgba(184, 134, 43, 0.12)",
      high: "#B04438",
      highBg: "rgba(176, 68, 56, 0.1)",
    },
  },

  font: {
    serif: `"Source Serif 4", "Source Serif Pro", "Iowan Old Style", Georgia, serif`,
    sans: `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`,
    mono: `"JetBrains Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace`,
    numeric: `"Inter", ui-monospace, Menlo, Consolas, monospace`,
  },

  size: {
    maxWidth: "1120px",
    gutter: "clamp(1.25rem, 4vw, 2.5rem)",
  },

  motion: {
    fade: {
      duration: 0.6,
      ease: [0.22, 0.61, 0.36, 1] as [number, number, number, number],
    },
    quick: {
      duration: 0.35,
      ease: [0.22, 0.61, 0.36, 1] as [number, number, number, number],
    },
  },
} as const;

export type Tokens = typeof tokens;
