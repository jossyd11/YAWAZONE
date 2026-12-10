import type * as THREE from 'three';
import type { OgAvatar } from '../../platform/og';

/** The limb groups of a built OG, keyed by side (-1 or 1). Rotate them about x to swing a limb. */
export interface OgRig {
  arms: Record<number, THREE.Group>;
  legs: Record<number, THREE.Group>;
}

export interface OgGroupData {
  /** Height of the head's top above the feet, in the model's own units (1 unit is one head height). */
  height: number;
  rig: OgRig;
  /** Frees every geometry, material and texture the model made. Call before dropping the group. */
  dispose: () => void;
}

export function buildOg(avatar: OgAvatar, options?: { theme?: 'light' | 'dark' }): THREE.Group & { userData: OgGroupData };
