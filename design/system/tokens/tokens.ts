// Burburinho design tokens: the single source of truth.
// `node design/system/tokens/build.ts` writes tokens.css and tokens.json from this file and
// fails if any text or data colour pair drops below its contrast target.
//
// Three layers:
//   1. primitive  – raw values with no meaning (paper-150, cobalt-500). Never used directly by components.
//   2. semantic   – what a value is for (--color-text, --color-accent). Components use these.
//   3. themes     – presentation stages (paper, night, meadow, ember and the six for games) re-map the stage semantics.

// ---------------------------------------------------------------- primitives

export const primitive = {
  color: {
    // Warm neutrals: a paper ground with a little yellow in it, never grey-blue.
    paper: {
      50: "#FCFBF8", 100: "#F6F4EF", 150: "#F3F1EC", 200: "#EAE6DE", 300: "#E4E0D6",
      400: "#DCD8CF", 500: "#C6C1B5", 600: "#837F77",
    },
    // Ink: a blue-black, so cobalt sits naturally in the same family.
    ink: { 300: "#B6BACD", 500: "#62656F", 600: "#555866", 700: "#50535F", 900: "#15171F" },
    cobalt: {
      50: "#E4E9FB", 100: "#C9D3F7", 300: "#8CA2FF", 500: "#1F44D6", 600: "#1736B4",
      800: "#1A2252", 900: "#101634",
    },
    raspberry: { 300: "#FF85B4", 600: "#B8245F" },
    teal: { 300: "#3FD0B8", 600: "#00796A" },
    ochre: { 300: "#F0B64A", 600: "#8A5D00" },
    violet: { 300: "#C2A8FF", 600: "#6B3FC0" },
    slate: { 300: "#AEB5C9", 400: "#6F78AD", 600: "#50566A" },
    green: { 300: "#5FD39A", 600: "#0A7049" },
    red: { 300: "#FF8A80", 600: "#B3261E" },
    meadow: { 50: "#F1F5EC", 200: "#DCE6D2", 600: "#5B6B57", 900: "#16301F" },
    ember: { 200: "#E9C9B9", 400: "#A77D6C", 800: "#3A221B", 900: "#24140F" },
    white: "#FFFFFF",
  },
  font: {
    display: '"Bricolage Grotesque", "Bricolage Grotesque Variable", ui-sans-serif, system-ui, sans-serif',
    text: '"DM Sans", "DM Sans Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  },
} as const;

const c = primitive.color;

// ---------------------------------------------------------------- application (light)

/** Semantic colours for the application chrome: workspace, editor, console, results, phone. */
export const app = {
  "color-bg": c.paper[150],
  "color-bg-subtle": c.paper[200],
  "color-bg-sunken": c.paper[300],
  "color-surface": c.paper[50],
  "color-surface-hover": c.white,
  "color-canvas": c.paper[300], // editor backdrop behind the slide
  "color-text": c.ink[900],
  "color-text-secondary": c.ink[600],
  "color-text-tertiary": c.ink[500],
  "color-text-on-accent": c.white,
  "color-text-inverse": c.paper[150],
  "color-border": c.paper[400],
  "color-border-strong": c.paper[500],
  "color-border-input": c.paper[600],
  "color-accent": c.cobalt[500],
  "color-accent-hover": c.cobalt[600],
  "color-accent-soft": c.cobalt[50],
  "color-accent-line": c.cobalt[100],
  "color-accent-text": c.cobalt[600],
  "color-focus": c.cobalt[500],
  "color-focus-inverse": c.cobalt[300],
  "color-success": c.green[600],
  "color-success-soft": "#E2F1E9",
  "color-success-line": "#BFDDCB",
  "color-danger": c.red[600],
  "color-danger-soft": "#FBE9E7",
  "color-danger-line": "#F0C4BF",
  "color-warning": c.ochre[600],
  "color-warning-soft": "#F8EED8",
  "color-warning-line": "#E8D3A6",
  "color-live": c.green[600],
  "color-dock": c.ink[900], // presenter dock and toasts: the one dark surface in a light app
  "color-dock-text": c.paper[150],
  "color-dock-muted": c.ink[300],
  "color-overlay": "rgb(21 23 31 / .38)",
  "color-notes": "#FBF3D9", // speaker-notes paper: private, so it looks different from anything projected
  "color-notes-line": "#EADBB0",
} as const;

// ---------------------------------------------------------------- presentation stages

export type StageTheme = {
  label: string;
  /** Saved presentations store the legacy id; the new id is an alias. Both must keep working. */
  legacy: keyof typeof legacyTheme;
  bg: string; surface: string; ink: string; ink2: string; line: string; ring: string; soft: string;
  accent: string; correct: string;
  /** Status colours on the phone, which takes its ground from the stage. */
  danger: string; warning: string; success: string;
  /** Answer colours in order A–F. Validated against bg for 3:1 (graphics) and 4.5:1 when used as text. */
  data: [string, string, string, string, string, string];
};

const onLight = { danger: c.red[600], warning: c.ochre[600], success: c.green[600] }, onDark = { danger: c.red[300], warning: c.ochre[300], success: c.green[300] };

export const stage: Record<(typeof legacyTheme)[keyof typeof legacyTheme], StageTheme> = {
  paper: {
    label: "Paper", legacy: "daylight",
    bg: c.paper[100], surface: c.paper[50], ink: c.ink[900], ink2: c.ink[700], line: c.paper[400], ring: c.paper[600], soft: c.paper[300],
    accent: c.cobalt[500], correct: c.green[600], ...onLight,
    data: [c.cobalt[500], c.raspberry[600], c.teal[600], c.ochre[600], c.violet[600], c.slate[600]],
  },
  night: {
    label: "Night", legacy: "midnight",
    bg: c.cobalt[900], surface: c.cobalt[800], ink: c.paper[150], ink2: c.ink[300], line: "#2A3466", ring: c.slate[400], soft: "#1E2750",
    accent: c.cobalt[300], correct: c.teal[300], ...onDark,
    data: [c.cobalt[300], c.raspberry[300], c.teal[300], c.ochre[300], c.violet[300], c.slate[300]],
  },
  meadow: {
    label: "Meadow", legacy: "meadow",
    bg: c.meadow[50], surface: "#F8FAF5", ink: c.meadow[900], ink2: "#46574A", line: c.meadow[200], ring: "#7E8C78", soft: "#E3EBDA",
    accent: "#2C6E3F", correct: "#2C6E3F", ...onLight,
    data: ["#2C6E3F", c.raspberry[600], c.cobalt[500], c.ochre[600], c.violet[600], c.slate[600]],
  },
  ember: {
    label: "Ember", legacy: "ember",
    bg: c.ember[900], surface: c.ember[800], ink: "#FFF1E6", ink2: c.ember[200], line: "#4A2E25", ring: c.ember[400], soft: "#33201A",
    accent: "#FF9A6B", correct: "#7FE0C4", ...onDark,
    data: ["#FF9A6B", "#FFD45C", "#7FE0C4", "#FF9FC0", "#C9B3FF", "#D7C3B7"],
  },
  // For games: the ground itself is the colour, so a room recognises the theme from the door.
  sea: {
    label: "Sea", legacy: "sea",
    bg: "#12309E", surface: "#1B3CB4", ink: "#FFFFFF", ink2: "#CDD8FF", line: "#3450BC", ring: "#8399EA", soft: "#1937AA",
    accent: "#FFD84D", correct: "#7FE7D0", danger: "#FFB0A8", warning: "#FFC857", success: "#7FE7B0",
    data: ["#FFD84D", "#7FE7D0", "#FF9EC4", "#FFB07A", "#CBB8FF", "#C9D6F2"],
  },
  lagoon: {
    label: "Lagoon", legacy: "lagoon",
    bg: "#053B3C", surface: "#0C4B4B", ink: "#F1FBF6", ink2: "#A9D3CB", line: "#1B5656", ring: "#5E9C96", soft: "#0A4545",
    accent: "#FF9E80", correct: "#B5E48C", ...onDark,
    data: ["#FF9E80", "#FFE07A", "#8FD3FF", "#F7A8D8", "#B5E48C", "#C8D6D2"],
  },
  mango: {
    label: "Mango", legacy: "mango",
    bg: "#FFD25E", surface: "#FFE08F", ink: "#2A1600", ink2: "#5A3900", line: "#E8B53A", ring: "#8F6714", soft: "#FFDA7A",
    accent: "#A3154E", correct: "#005A44", danger: "#9A1B14", warning: "#6B4500", success: "#005A3A",
    data: ["#A3154E", "#1C3FC8", "#00594E", "#7A3E00", "#5B2DB0", "#3F4457"],
  },
  guava: {
    label: "Guava", legacy: "guava",
    bg: "#FFDDE2", surface: "#FFEEF0", ink: "#3A0B1C", ink2: "#74324A", line: "#F2BBC5", ring: "#A8697B", soft: "#FFD0D8",
    accent: "#B5173F", correct: "#006650", danger: "#A31D15", warning: "#744B00", success: "#00613E",
    data: ["#B5173F", "#1F44D6", "#00695C", "#7A4E00", "#6B3FC0", "#50566A"],
  },
  grape: {
    label: "Grape", legacy: "grape",
    bg: "#35104A", surface: "#46195F", ink: "#FDF3FF", ink2: "#D9BFE6", line: "#552A70", ring: "#9A74B0", soft: "#401656",
    accent: "#C6F04D", correct: "#C6F04D", ...onDark,
    data: ["#C6F04D", "#FF9ECF", "#7FD8FF", "#FFC46B", "#C9B3FF", "#E3D3EA"],
  },
  /** For a weak projector or a bright room. */
  contrast: {
    label: "High contrast", legacy: "contrast",
    bg: "#000000", surface: "#141414", ink: "#FFFFFF", ink2: "#D6D6D6", line: "#3A3A3A", ring: "#8A8A8A", soft: "#222222",
    accent: "#FFE500", correct: "#6FE39A", ...onDark,
    data: ["#FFE500", "#4FC3FF", "#FF8FC7", "#6FE39A", "#FFA24D", "#D6D6D6"],
  },
};

/** Old theme ids found in saved presentations → stage theme. Never remove an entry. */
export const legacyTheme = { daylight: "paper", midnight: "night", meadow: "meadow", ember: "ember", sea: "sea", lagoon: "lagoon", mango: "mango", guava: "guava", grape: "grape", contrast: "contrast" } as const;

// ---------------------------------------------------------------- type

export const type = {
  family: { display: "var(--font-display)", text: "var(--font-text)" },
  weight: { regular: 400, medium: 500, semibold: 600, bold: 700, heavy: 800 },
  /** Application scale in px (1.125 steps near body, wider for display). */
  size: { 2: 11, 3: 12, 4: 13, 5: 14, 6: 15, 7: 16, 8: 18, 9: 21, 10: 24, 11: 30, 12: 40, 13: 54, 14: 64 },
  leading: { tight: 1.04, snug: 1.15, normal: 1.4, relaxed: 1.55 },
  /**
   * Tracking, relaxed from Concept D: big display type stays characterful but opens up.
   * Applied by size, never by hand: text ≤ 18px = 0, display 21–30 = -0.008em, 40 = -0.016em, 54+ = -0.022em.
   */
  tracking: { body: "0", display: "-0.008em", large: "-0.016em", huge: "-0.022em", wordmark: "-0.035em", code: "0.04em" },
  /** Projector scale, in container-query width units, so one slide renders the same at any size. */
  stage: {
    question: "3.5cqw", "question-long": "2.8cqw", title: "5.6cqw", number: "3.8cqw", "number-dense": "3.4cqw",
    label: "1.85cqw", "label-dense": "1.6cqw", meta: "1.4cqw", code: "2.7cqw", "code-big": "6.4cqw", footnote: "1.3cqw",
  },
} as const;

// ---------------------------------------------------------------- space, geometry, borders, elevation

export const space = { 0: 0, px: 1, 0.5: 2, 1: 4, 1.5: 6, 2: 8, 2.5: 10, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64, 20: 80 } as const;

export const radius = { xs: 4, s: 6, m: 10, l: 16, xl: 24, full: 999 } as const;

export const size = {
  "control-s": 28, "control-m": 32, "control-l": 40,
  /** Phone answers and primary actions: comfortably above the 44px minimum. */
  "touch-min": 44, "touch-row": 64, "touch-button": 56,
  "icon-s": 13, "icon-m": 16, "icon-l": 20,
  "rail": 220, "rail-collapsed": 64, "inspector": 300, "sidenav": 232, "topbar": 56,
} as const;

export const border = { hairline: 1, control: 1.5, strong: 2, focus: 2, "focus-offset": 2 } as const;

/** Elevation is mostly borders. Shadows only where something floats over content. */
export const elevation = {
  0: "none",
  1: "0 1px 0 rgb(21 23 31 / .04)",
  2: "0 1px 2px rgb(21 23 31 / .06), 0 8px 24px -8px rgb(21 23 31 / .18)",
  3: "0 2px 6px rgb(21 23 31 / .08), 0 24px 60px -16px rgb(21 23 31 / .32)",
} as const;

// ---------------------------------------------------------------- motion

export const motion = {
  duration: { instant: 80, fast: 140, base: 200, slow: 320, reveal: 600, arrival: 450 },
  easing: {
    standard: "cubic-bezier(.2, .75, .2, 1)",
    enter: "cubic-bezier(0, 0, .2, 1)",
    exit: "cubic-bezier(.4, 0, 1, 1)",
    pop: "cubic-bezier(.3, 1.6, .5, 1)", // a dot landing: one small overshoot, never a bounce loop
  },
  /** Reveal choreography: columns start 100ms apart, dots 12ms apart, capped so the longest reveal is ~1.4s. */
  stagger: { column: 100, dot: 12, "dot-max": 700 },
} as const;

// ---------------------------------------------------------------- layout

export const breakpoint = { phone: 480, tablet: 860, laptop: 1100, desktop: 1440, wide: 1920 } as const;
export const layout = {
  "content-max": 1280, "collection-max": 1720, "reading-max": 680, "phone-max": 520,
  "stage-aspect": "16 / 9", "gutter": 24, "gutter-phone": 16,
} as const;

// ---------------------------------------------------------------- data visualization

export const dataviz = {
  /** At most this many dots in the room. The unit (people per dot) is chosen from audience size before voting. */
  maxDots: 200,
  /** Units allowed, smallest first. A room of n uses the smallest unit with ceil(n / unit) ≤ maxDots. */
  units: [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000],
  maxAnswers: 6,
  /** Percentages use largest-remainder rounding so a chart always sums to 100. */
  rounding: "largest-remainder",
  dotGap: 0.2, // gap as a share of dot pitch
} as const;
