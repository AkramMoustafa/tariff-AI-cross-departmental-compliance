// Design tokens for the landing page.
// Change a value here and it propagates everywhere.
// Risk colors live only in the product mockup so they keep their status meaning.

export const tokens = {
  color: {
    paper: "#FFFFFF",
    paperAlt: "#F7F8FB",
    paperElevated: "#FFFFFF",
    ink: "#0B1E3F",
    inkSecondary: "#1F2C47",
    inkMuted: "#5B6478",
    inkFaint: "#8B93A3",
    rule: "#E6E9F0",
    ruleStrong: "#CBD2DE",
    accent: "#0F6B4E",
    accentHover: "#0B543D",
    accentSoft: "#E6F2ED",
    accentFaint: "rgba(15, 107, 78, 0.08)",

    risk: {
      low: "#0F6B4E",
      lowBg: "rgba(15, 107, 78, 0.1)",
      medium: "#A9741A",
      mediumBg: "rgba(169, 116, 26, 0.12)",
      high: "#B43A2C",
      highBg: "rgba(180, 58, 44, 0.1)",
    },
  },

  font: {
    sans: `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`,
    mono: `"JetBrains Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace`,
  },

  radius: {
    sm: "6px",
    md: "10px",
    lg: "14px",
    pill: "999px",
  },

  shadow: {
    sm: "0 1px 2px rgba(11, 30, 63, 0.05)",
    md: "0 4px 16px rgba(11, 30, 63, 0.06), 0 1px 3px rgba(11, 30, 63, 0.04)",
    lg: "0 18px 48px rgba(11, 30, 63, 0.1), 0 2px 6px rgba(11, 30, 63, 0.04)",
  },

  size: {
    maxWidth: "1180px",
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
