/**
 * The color check-in kiosk's own rules (apps/portal-terminal/src/kiosk), for the dashboard's preview: wording, scene
 * colors, black-or-white text and fonts. Plain data and functions with no imports, so the kiosk's
 * `preview-parity.test.ts` can check them against the kiosk's `copy.ts`, `profile.ts`, `contrast.ts` and `fonts.ts`.
 * A change on either side fails that test until the other side follows.
 */

export type CheckInRulesLanguage = "en" | "es";

export interface CheckInScreenCopy {
  headline: string;
  earn: string;
  everyVisit: string;
  scanLive: string;
  join: string;
}

const SCAN_LIVE = {
  en: "Scan it live. Photos of this code won’t work.",
  es: "Escanéelo aquí. Las fotos de este código no funcionan.",
} as const;
const JOIN = {
  en: "NEW HERE? SCAN TO JOIN FREE",
  es: "¿ES NUEVO? ESCANEE Y ÚNASE GRATIS",
} as const;
const HEADLINE = { en: "CHECK IN HERE.", es: "ESCANEE AQUÍ." } as const;

type Mode = "PUNCH" | "POINTS" | "BOTH";

const MODE_COPY: Record<
  Mode,
  Record<CheckInRulesLanguage, { earn: string; everyVisit: string }>
> = {
  PUNCH: {
    en: {
      earn: "SCAN THE SCREEN, GET TODAY’S PUNCH",
      everyVisit: "Scan every visit to earn your punch.",
    },
    es: {
      earn: "ESCANEE Y GANE SU SELLO DE HOY",
      everyVisit: "Escanee en cada visita para ganar su sello.",
    },
  },
  BOTH: {
    en: {
      earn: "SCAN FOR TODAY’S PUNCH AND POINTS",
      everyVisit: "Scan every visit to earn punches and points.",
    },
    es: {
      earn: "ESCANEE Y GANE SELLO Y PUNTOS",
      everyVisit: "Escanee en cada visita para ganar sellos y puntos.",
    },
  },
  POINTS: {
    en: {
      earn: "SCAN THE SCREEN, EARN YOUR POINTS",
      everyVisit: "Scan every visit to earn points.",
    },
    es: {
      earn: "ESCANEE Y GANE SUS PUNTOS",
      everyVisit: "Escanee en cada visita para ganar puntos.",
    },
  },
};

/** The screen's wording for a program mode; a mode it doesn't know reads as punches. */
export function checkInScreenCopy(
  programMode: string,
  language: CheckInRulesLanguage
): CheckInScreenCopy {
  const upper = programMode.trim().toUpperCase();
  const mode: Mode = upper === "POINTS" || upper === "BOTH" ? upper : "PUNCH";
  return {
    headline: HEADLINE[language],
    ...MODE_COPY[mode][language],
    scanLive: SCAN_LIVE[language],
    join: JOIN[language],
  };
}

/** Loom's own teal: the background when a tenant has no brand color yet. */
export const CHECK_IN_FALLBACK_BRAND = "#155E75";
export const CHECK_IN_BLACK = "#000000";
export const CHECK_IN_WHITE = "#FFFFFF";

function parseHex(hex: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1]!, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function luminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Black or white, whichever has the higher contrast on the background (WCAG AA for any color). */
export function checkInTextColor(background: string): string {
  const rgb = parseHex(background);
  if (!rgb) return CHECK_IN_BLACK;
  const l = luminance(rgb);
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? CHECK_IN_BLACK : CHECK_IN_WHITE;
}

/**
 * The background of the scene at `index`: the brand color itself, on every scene (scenes differ by pattern only), taken
 * exactly as the kiosk's Worker passes it on: "#RRGGBB", trimmed; anything else is Loom teal, as on the screen.
 *
 * @param _index Every scene has the same background; kept so existing callers still compile.
 * @param _accentColor Ignored. Kept so existing callers still compile; scenes no longer use the accent color.
 */
export function checkInSceneBackground(
  _index: number,
  brandColor?: string | null,
  _accentColor?: string | null
): string {
  const trimmed = brandColor?.trim() ?? "";
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed : CHECK_IN_FALLBACK_BRAND;
}

const SYSTEM_STACK = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

interface Font {
  family: string;
  /** The Google Fonts query, as the screen requests it: display faces have one weight. */
  query: string;
}

const HEADING_FONTS: Record<string, Font> = {
  ARCHIVO_BLACK: { family: "Archivo Black", query: "Archivo+Black" },
  ANTON: { family: "Anton", query: "Anton" },
  BEBAS_NEUE: { family: "Bebas Neue", query: "Bebas+Neue" },
  DM_SERIF_DISPLAY: { family: "DM Serif Display", query: "DM+Serif+Display" },
};
const BODY_FONTS: Record<string, Font> = {
  QUICKSAND: { family: "Quicksand", query: "Quicksand:wght@500;600;700" },
  NUNITO: { family: "Nunito", query: "Nunito:wght@500;600;700" },
  DM_SANS: { family: "DM Sans", query: "DM+Sans:wght@500;600;700" },
  INTER: { family: "Inter", query: "Inter:wght@500;600;700" },
};
/** The portal's own fonts (`fontKey`): what the screen uses when no display font is chosen. */
const PORTAL_FONTS: Record<string, Font> = {
  INTER: BODY_FONTS.INTER!,
  MANROPE: { family: "Manrope", query: "Manrope:wght@500;600;700;800" },
  PLUS_JAKARTA_SANS: {
    family: "Plus Jakarta Sans",
    query: "Plus+Jakarta+Sans:wght@500;600;700;800",
  },
};

/**
 * The fonts the screen uses: each display font, else the portal font (`fontKey`, else Inter), behind the system font;
 * and the one Google Fonts stylesheet that loads both.
 */
export function checkInScreenFonts(
  headingFont: string | null,
  bodyFont: string | null,
  fontKey: string
): { heading: string; body: string; href: string } {
  const portal = PORTAL_FONTS[fontKey] ?? PORTAL_FONTS.INTER!;
  const heading = HEADING_FONTS[headingFont ?? ""] ?? portal;
  const body = BODY_FONTS[bodyFont ?? ""] ?? portal;
  const queries = [...new Set([heading.query, body.query])];
  return {
    heading: `'${heading.family}', ${SYSTEM_STACK}`,
    body: `'${body.family}', ${SYSTEM_STACK}`,
    href: `https://fonts.googleapis.com/css2?${queries.map((q) => `family=${q}`).join("&")}&display=swap`,
  };
}
