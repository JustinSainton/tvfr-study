/**
 * Motion tokens — exponential easings, deliberate durations.
 * Use with react-native-reanimated withTiming/withSpring.
 */
import { Easing } from 'react-native-reanimated';

export const duration = {
  instant: 80,    // button press feedback
  fast:    160,   // tile flip, mini reveals
  base:    280,   // screen-level entrances
  slow:    460,   // hero moments (color transitions on topic)
  glacial: 900,   // flag raising (e.g. crown awarded)
} as const;

export const easing = {
  // Exponential ease-out. Natural deceleration for almost everything.
  out:   Easing.bezier(0.16, 1, 0.3, 1),
  // Sharper out. Use for haptic-paired confirmations.
  outExpo: Easing.bezier(0.22, 1, 0.36, 1),
  // Smooth in/out for reversible states (expand/collapse).
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  // Gentle in. Use for exits only.
  in:    Easing.bezier(0.55, 0, 0.9, 0.2),
} as const;

export const spring = {
  // Used for tactile spring on press / release. Fast settle, no overshoot feel.
  snappy: { damping: 22, stiffness: 320, mass: 0.8 },
  // Used when a topic advances color bucket — a small earned bounce.
  earned: { damping: 14, stiffness: 220, mass: 0.9 },
  // Used when dragging / scrubbing.
  soft:   { damping: 28, stiffness: 180, mass: 1.0 },
} as const;
