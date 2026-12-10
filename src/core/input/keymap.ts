/**
 * Key bindings. Pure: no DOM.
 *
 * The game reads fixed key codes everywhere (`consume('Space')` and so on). Rather than change every call site,
 * a pressed key is translated once, where keys enter `Input`: the physical key the player pressed becomes the
 * code the game expects for that action. So "dash on J" makes physical `KeyJ` arrive as `Space`.
 *
 * Rebinding swaps, so no action is ever left without a key and no two actions share one. A key that no action
 * uses (Escape, digits, arrows, comma, period, Shift) passes through unchanged and cannot be rebound.
 */

export interface ActionDef {
  readonly id: string;
  readonly label: string;
  /** The code the game reads for this action, and the default key. */
  readonly code: string;
}

export const ACTIONS = [
  { id: 'moveUp', label: 'Move up', code: 'KeyW' },
  { id: 'moveLeft', label: 'Move left', code: 'KeyA' },
  { id: 'moveDown', label: 'Move down', code: 'KeyS' },
  { id: 'moveRight', label: 'Move right', code: 'KeyD' },
  { id: 'dash', label: 'Dash', code: 'Space' },
  { id: 'melee', label: 'Melee swing', code: 'KeyF' },
  { id: 'punch', label: 'Quick punch', code: 'KeyX' },
  { id: 'jump', label: 'Jump, hold to levitate', code: 'KeyC' },
  { id: 'hop', label: 'Boost-hop', code: 'KeyZ' },
  { id: 'visor', label: 'Visor beam', code: 'KeyV' },
  { id: 'vehicle', label: 'Enter or leave vehicle', code: 'KeyE' },
  { id: 'unbind', label: 'Unbind a cage', code: 'KeyG' },
  { id: 'scrub', label: 'Scrub glass', code: 'KeyR' },
  { id: 'radio', label: 'Vehicle radio', code: 'KeyQ' },
  { id: 'shoulder', label: 'Swap camera shoulder', code: 'KeyB' },
  { id: 'recenter', label: 'Recenter camera', code: 'KeyN' },
  { id: 'pause', label: 'Pause (Esc always works)', code: 'KeyP' },
] as const satisfies readonly ActionDef[];

export type ActionId = (typeof ACTIONS)[number]['id'];
export type Bindings = Record<ActionId, string>;

export const DEFAULT_BINDINGS: Readonly<Bindings> = Object.freeze(Object.fromEntries(ACTIONS.map((a) => [a.id, a.code])) as Bindings);

/** Keys a player may bind: the letters and Space. */
export function isAllowedKey(code: unknown): code is string {
  return typeof code === 'string' && (code === 'Space' || /^Key[A-Z]$/.test(code));
}

const ALL_ALLOWED: readonly string[] = ['Space', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c) => `Key${c}`)];

/**
 * A valid binding set from anything: unknown input gives the defaults, a bad or repeated key falls back to the
 * action's default, and if that default is taken the first free allowed key is used. The result always has an
 * allowed, unique key for every action.
 */
export function sanitizeBindings(raw: unknown): Bindings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out = {} as Bindings;
  const used = new Set<string>();
  const pending: ActionId[] = [];
  for (const a of ACTIONS) {
    const want = src[a.id];
    if (isAllowedKey(want) && !used.has(want)) {
      out[a.id] = want;
      used.add(want);
    } else {
      pending.push(a.id);
    }
  }
  for (const id of pending) {
    const def = DEFAULT_BINDINGS[id];
    const code = !used.has(def) ? def : ALL_ALLOWED.find((k) => !used.has(k)) ?? def;
    out[id] = code;
    used.add(code);
  }
  return out;
}

/**
 * Binds `action` to `code`. If another action already has `code`, the two swap keys. An unusable key changes nothing.
 * Returns a new object.
 */
export function rebind(bindings: Readonly<Bindings>, action: ActionId, code: string): Bindings {
  if (!isAllowedKey(code) || !(action in bindings)) return { ...bindings };
  const out = { ...bindings };
  const mine = out[action];
  if (mine === code) return out;
  const other = (Object.keys(out) as ActionId[]).find((id) => id !== action && out[id] === code);
  out[action] = code;
  if (other) out[other] = mine;
  return out;
}

/** True when the bindings are the defaults. */
export function isDefault(b: Readonly<Bindings>): boolean {
  return ACTIONS.every((a) => b[a.id] === a.code);
}

/**
 * physical code to the code the game reads. A key bound to an action maps to that action's code. A key that is the
 * default of some action but is not bound to it any more maps to '' (nothing), so it cannot trigger the old action.
 */
export function buildTranslation(bindings: Readonly<Bindings>): Map<string, string> {
  const map = new Map<string, string>();
  for (const a of ACTIONS) map.set(bindings[a.id], a.code);
  for (const a of ACTIONS) if (!map.has(a.code)) map.set(a.code, '');
  return map;
}

/** The code the game should see for a physical key. '' means ignore the key. Unmapped keys pass through. */
export function translate(map: ReadonlyMap<string, string>, physical: string): string {
  const t = map.get(physical);
  return t === undefined ? physical : t;
}

/** How a key is written on screen: `KeyF` is F, `Space` is SPACE. */
export function keyLabel(code: string): string {
  if (code === 'Space') return 'SPACE';
  const m = /^Key([A-Z])$/.exec(code);
  return m ? m[1] : code.toUpperCase();
}

/** The key the player has for an action, as it should be shown. */
export function actionKeyLabel(bindings: Readonly<Bindings>, action: ActionId): string {
  return keyLabel(bindings[action]);
}
