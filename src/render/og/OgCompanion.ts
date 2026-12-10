import * as THREE from 'three';
import { gaitPose, startState, stepFollow, type FollowState } from '../../core/og/companionFollow';
import { damp, wrapAngle } from '../../core/math';
import type { OgAvatar } from '../../platform/og';
import type { OgGroupData } from './ogModel';

/** CHAGY is 1.95 m. The OG keeps the spec's proportions (big head, small body) and is scaled by one factor. */
export const COMPANION_HEIGHT = 1.55;
/** YAWAZONE's team marker: the echo cyan the player's side uses. */
const MARKER_COLOR = 0x6ff7ff;

export interface CompanionFrame {
  /** Seconds to advance. 0 holds the pose (paused). */
  dt: number;
  /** A run is in play, CHAGY is alive and on foot. */
  active: boolean;
  x: number;
  z: number;
  /** Where CHAGY aims. Used only for the first placement. */
  aim: number;
  /** CHAGY's velocity, which says which way "behind" is. */
  vx: number;
  vz: number;
}

/**
 * The player's OG as a companion that follows CHAGY. It is visual only: no collision, no damage, no effect on
 * score. The recipe it is built from is never stored or sent; this class keeps only the built model.
 * The model code and its data (about 190 kB) are loaded the first time an OG arrives, not with the game.
 */
export class OgCompanion {
  /** Add this to the scene. The game's ground lift adds terrain height to it. */
  readonly root = new THREE.Group();
  private readonly inner = new THREE.Group();
  private readonly marker: THREE.Mesh;
  private model: (THREE.Group & { userData: OgGroupData }) | null = null;
  private state: FollowState | null = null;
  private moveHeading = 0;
  private enabled = true;
  private wasActive = false;
  private idleT = 0;
  /** The newest `setAvatar` wins; an older import that finishes late is dropped. */
  private ticket = 0;

  constructor() {
    this.root.name = 'og-companion';
    this.root.visible = false;
    this.root.add(this.inner);
    const ring = new THREE.RingGeometry(0.42, 0.5, 48);
    ring.rotateX(-Math.PI / 2);
    this.marker = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: MARKER_COLOR, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    this.marker.position.y = 0.04;
    this.marker.renderOrder = 2;
    this.root.add(this.marker);
  }

  get hasModel(): boolean {
    return this.model !== null;
  }

  /** The player's on/off choice. */
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.root.visible = false;
  }

  /**
   * Builds the companion for this OG, or removes it for null (guest, preview, sign-out). The old model is
   * disposed first, so changing a look never leaks geometry or textures.
   */
  async setAvatar(avatar: OgAvatar | null): Promise<void> {
    const mine = ++this.ticket;
    this.clearModel();
    if (!avatar) return;
    try {
      const { buildOg } = await import('./ogModel.js');
      if (mine !== this.ticket) return;
      const model = buildOg(avatar, { theme: 'dark' });
      const scale = COMPANION_HEIGHT / Math.max(0.1, model.userData.height);
      model.scale.setScalar(scale);
      this.inner.add(model);
      this.model = model;
      this.state = null; // appears beside CHAGY on the next active frame
    } catch (err) {
      // the model code failed to load or build: no companion, and the game carries on
      console.warn('OG companion unavailable', err instanceof Error ? err.message : '');
      this.clearModel();
    }
  }

  private clearModel(): void {
    if (this.model) {
      this.inner.remove(this.model);
      this.model.userData.dispose();
      this.model = null;
    }
    this.state = null;
    this.root.visible = false;
  }

  update(f: CompanionFrame): void {
    const show = this.enabled && this.model !== null && f.active;
    this.root.visible = show;
    if (!show || !this.model) {
      this.wasActive = false;
      return;
    }
    const speedNow = Math.hypot(f.vx, f.vz);
    if (!this.wasActive || this.state === null) {
      // a run began, or CHAGY got off a vehicle, or he respawned: stand next to him, not where it last was
      this.moveHeading = f.aim;
      this.state = startState({ x: f.x, z: f.z, heading: f.aim });
    }
    this.wasActive = true;

    const dt = f.dt;
    if (dt > 0) {
      // "behind" follows the way CHAGY actually walks, not where he aims, so aiming does not swing it round him
      if (speedNow > 0.8) this.moveHeading = wrapAngle(this.moveHeading + wrapAngle(Math.atan2(f.vx, f.vz) - this.moveHeading) * damp(5, dt));
      this.state = stepFollow(this.state, { x: f.x, z: f.z, heading: this.moveHeading }, dt);
      this.idleT += dt;
    }

    const s = this.state;
    this.root.position.x = s.x; // y is left to the game's ground lift
    this.root.position.z = s.z;
    this.root.rotation.y = s.heading;

    const pose = gaitPose(s.speed, s.phase, this.idleT);
    const rig = this.model.userData.rig;
    // positive swing moves the foot forward (+z), which is a negative turn about x for a limb hanging down
    for (const side of [-1, 1] as const) {
      const leg = rig.legs[side], arm = rig.arms[side];
      if (leg) leg.rotation.x = -side * pose.legSwing;
      if (arm) arm.rotation.x = -side * pose.armSwing;
    }
    this.model.rotation.x = pose.lean; // the whole figure leans as one piece, so the waist cannot pinch
    this.model.position.y = pose.bob;
    (this.marker.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(this.idleT * 3) * 0.1;
  }

  dispose(): void {
    this.ticket++;
    this.clearModel();
    this.marker.geometry.dispose();
    (this.marker.material as THREE.Material).dispose();
    this.root.removeFromParent();
  }
}
