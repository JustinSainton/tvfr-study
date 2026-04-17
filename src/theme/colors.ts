/**
 * Dark "field manual, after dark" palette.
 * Warm-tinted near-black base; earthy saturated state colors (pine, ember, emergency).
 * All values in hex (React Native paint engine). Computed from OKLCH for perceptual evenness.
 */
export const colors = {
  bg: '#17191d',
  bgElevated: '#1f2228',
  surface: '#272b32',
  surfaceHigh: '#31363e',

  hairline: '#3b414a',
  divider: 'rgba(244, 242, 236, 0.08)',

  textPrimary: '#f4f2ec',
  textSecondary: '#9ca1a9',
  textTertiary: '#6a7079',
  textDisabled: '#4a4f57',

  // Topic-state colors (decay timeline)
  fresh: '#5ea168',        // pine green — recently studied
  freshDim: '#2e5336',
  fading: '#d4913d',       // ember orange — getting stale
  fadingDim: '#5a3f1c',
  stale: '#c64430',        // emergency red — dangerously old
  staleDim: '#5a1e16',
  unreviewed: '#4a4f57',   // never studied — charcoal
  crown: '#d6b870',        // burnished gold — mastered
  crownDim: '#564829',

  // Accents
  accent: '#d6b870',
  accentDim: '#7a6938',
  success: '#5ea168',
  warning: '#d4913d',
  danger: '#c64430',

  // Overlays
  scrim: 'rgba(0, 0, 0, 0.55)',
  tint: 'rgba(214, 184, 112, 0.08)', // subtle gold wash for selected states
} as const;

export type ColorKey = keyof typeof colors;
