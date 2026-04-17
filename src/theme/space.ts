/**
 * 4pt spacing scale with semantic tokens.
 * Prefer gap over margin; pick steps intentionally to create rhythm.
 */
export const space = {
  xxs: 2,
  xs:  4,
  sm:  8,
  md:  12,
  base: 16,
  lg:  24,
  xl:  32,
  xxl: 48,
  xxxl: 64,
} as const;

export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const hitSlop = { top: 8, right: 8, bottom: 8, left: 8 } as const;
