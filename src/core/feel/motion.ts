/**
 * One place that decides how much motion and impact the game shows. Pure.
 *
 * Inputs are the player's screen-shake setting (`true`, `false`, or `null` to follow the system) and the operating
 * system's reduced-motion request. Every motion effect asks this policy instead of deciding for itself, so the two
 * settings mean the same thing everywhere:
 *
 * - shake off: no camera shake, no camera kick (field of view and roll), no HUD jitter.
 * - reduced motion from the system: the same, even if the shake setting says on; plus no decorative UI animation
 *   and a shorter hit-stop (the brief freeze on a hit).
 * - The hit-stop is never removed: it is timing feedback, not movement, so it stays in a shorter form.
 */
import { shakeEnabled } from '../profile/profile';

export interface MotionInput {
  /** The profile's shake setting. */
  shake: boolean | null;
  /** The operating system asks for reduced motion. */
  osReduced: boolean;
}

export interface MotionPolicy {
  /** Screen shake on. */
  shake: boolean;
  /** Camera kicks (field of view and roll) on hits, dashes and landings. */
  cameraKick: boolean;
  /** The HUD jitters when time debt is high. */
  hudJitter: boolean;
  /** Decorative UI animation (pulses, pop-ins, glitch) is switched off. */
  calmUi: boolean;
  /** Multiplies the length of the hit-stop. */
  hitstopScale: number;
}

export const CALM_HITSTOP = 0.4;

export function motionPolicy(i: MotionInput): MotionPolicy {
  const shake = shakeEnabled({ shake: i.shake }, i.osReduced);
  return {
    shake,
    cameraKick: shake && !i.osReduced,
    hudJitter: shake && !i.osReduced,
    calmUi: i.osReduced,
    hitstopScale: i.osReduced ? CALM_HITSTOP : 1,
  };
}
