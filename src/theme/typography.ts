/**
 * Type scale (rem-ish, fixed steps — no fluid sizing in app UI).
 * Pairs Archivo (display, industrial) + Geist (body) + Geist Mono (numbers).
 */
export const fonts = {
  display: 'Archivo_700Bold',
  displayMedium: 'Archivo_500Medium',
  body: 'Geist_400Regular',
  bodyMedium: 'Geist_500Medium',
  bodyBold: 'Geist_600SemiBold',
  mono: 'GeistMono_400Regular',
  monoMedium: 'GeistMono_500Medium',
} as const;

export const type = {
  // Display
  hero:    { fontFamily: fonts.display,       fontSize: 40, lineHeight: 44, letterSpacing: -0.8 },
  title:   { fontFamily: fonts.display,       fontSize: 28, lineHeight: 32, letterSpacing: -0.4 },
  heading: { fontFamily: fonts.displayMedium, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },

  // Body
  bodyLg:     { fontFamily: fonts.body,       fontSize: 17, lineHeight: 24 },
  body:       { fontFamily: fonts.body,       fontSize: 15, lineHeight: 22 },
  bodyMedium: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 22 },
  bodySm:     { fontFamily: fonts.body,       fontSize: 13, lineHeight: 18 },

  // UI
  button:  { fontFamily: fonts.bodyBold,      fontSize: 15, lineHeight: 20, letterSpacing: 0.1 },
  caption: { fontFamily: fonts.bodyMedium,    fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  label:   { fontFamily: fonts.bodyMedium,    fontSize: 11, lineHeight: 14, letterSpacing: 0.8, textTransform: 'uppercase' as const },

  // Numeric
  statBig:  { fontFamily: fonts.monoMedium,   fontSize: 48, lineHeight: 52, fontVariant: ['tabular-nums'], letterSpacing: -1 },
  stat:     { fontFamily: fonts.monoMedium,   fontSize: 22, lineHeight: 26, fontVariant: ['tabular-nums'] },
  timer:    { fontFamily: fonts.monoMedium,   fontSize: 64, lineHeight: 68, fontVariant: ['tabular-nums'], letterSpacing: -2 },
};
