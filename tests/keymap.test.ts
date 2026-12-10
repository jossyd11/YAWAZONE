import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ACTIONS, DEFAULT_BINDINGS, actionKeyLabel, buildTranslation, isAllowedKey, isDefault, keyLabel, rebind, sanitizeBindings, translate, type ActionId, type Bindings } from '../src/core/input/keymap';

const ids = ACTIONS.map((a) => a.id) as ActionId[];
const allowed = ['Space', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c) => `Key${c}`)];
const unique = (b: Bindings) => new Set(Object.values(b)).size === Object.keys(b).length;
const valid = (b: Bindings) => ids.every((id) => isAllowedKey(b[id])) && unique(b);

describe('defaults (A3)', () => {
  it('match the keys the game reads today', () => {
    expect(DEFAULT_BINDINGS).toMatchObject({ moveUp: 'KeyW', moveLeft: 'KeyA', moveDown: 'KeyS', moveRight: 'KeyD', dash: 'Space', melee: 'KeyF', punch: 'KeyX', jump: 'KeyC', hop: 'KeyZ', visor: 'KeyV', vehicle: 'KeyE', unbind: 'KeyG', scrub: 'KeyR', radio: 'KeyQ', shoulder: 'KeyB', recenter: 'KeyN', pause: 'KeyP' });
    expect(valid({ ...DEFAULT_BINDINGS })).toBe(true);
    expect(isDefault({ ...DEFAULT_BINDINGS })).toBe(true);
  });
  it('translate to themselves', () => {
    const m = buildTranslation(DEFAULT_BINDINGS);
    for (const a of ACTIONS) expect(translate(m, a.code)).toBe(a.code);
  });
  it('only letters and Space can be bound; Escape, digits, arrows, Shift and punctuation cannot', () => {
    for (const k of ['Escape', 'Digit1', 'Numpad1', 'ArrowUp', 'ShiftLeft', 'Comma', 'Period', 'Tab', 'Enter', 'F5', '', 'keyA', 'KeyAA']) expect(isAllowedKey(k)).toBe(false);
    for (const k of allowed) expect(isAllowedKey(k)).toBe(true);
    expect(isAllowedKey(undefined)).toBe(false);
    expect(isAllowedKey(7)).toBe(false);
  });
});

describe('rebinding swaps (A4)', () => {
  it('moves an action to a free key and leaves its old key unused', () => {
    const b = rebind(DEFAULT_BINDINGS, 'dash', 'KeyJ');
    expect(b.dash).toBe('KeyJ');
    expect(Object.values(b)).not.toContain('Space');
    expect(valid(b)).toBe(true);
    const m = buildTranslation(b);
    expect(translate(m, 'KeyJ')).toBe('Space'); // the game sees Space: dash
    expect(translate(m, 'Space')).toBe('');      // the old key does nothing
  });
  it('swaps with the action that already has the key', () => {
    const b = rebind(DEFAULT_BINDINGS, 'dash', 'KeyF'); // F was melee
    expect(b.dash).toBe('KeyF');
    expect(b.melee).toBe('Space');
    const m = buildTranslation(b);
    expect(translate(m, 'KeyF')).toBe('Space');
    expect(translate(m, 'Space')).toBe('KeyF');
  });
  it('ignores an unusable key, an unknown action, and rebinding to the same key', () => {
    expect(rebind(DEFAULT_BINDINGS, 'dash', 'Escape')).toEqual(DEFAULT_BINDINGS);
    expect(rebind(DEFAULT_BINDINGS, 'nope' as ActionId, 'KeyJ')).toEqual(DEFAULT_BINDINGS);
    expect(rebind(DEFAULT_BINDINGS, 'dash', 'Space')).toEqual(DEFAULT_BINDINGS);
  });
  it('does not change the object it is given', () => {
    const before = JSON.stringify(DEFAULT_BINDINGS);
    rebind(DEFAULT_BINDINGS, 'dash', 'KeyJ');
    expect(JSON.stringify(DEFAULT_BINDINGS)).toBe(before);
  });
  it('after any sequence of rebinds every action has exactly one allowed key, and every action is reachable', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.constantFrom(...ids), fc.constantFrom(...allowed, 'Escape', 'Digit1')), { maxLength: 60 }), (steps) => {
      let b: Bindings = { ...DEFAULT_BINDINGS };
      for (const [id, code] of steps) b = rebind(b, id, code);
      if (!valid(b)) return false;
      const m = buildTranslation(b);
      // each action's game code is produced by exactly its own key
      for (const a of ACTIONS) {
        const sources = [...m.entries()].filter(([, logical]) => logical === a.code).map(([p]) => p);
        if (sources.length !== 1 || sources[0] !== b[a.id]) return false;
      }
      return true;
    }));
  });
  it('a key no action uses passes through unchanged, whatever the bindings', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.constantFrom(...ids), fc.constantFrom(...allowed)), { maxLength: 30 }), (steps) => {
      let b: Bindings = { ...DEFAULT_BINDINGS };
      for (const [id, code] of steps) b = rebind(b, id, code);
      const m = buildTranslation(b);
      return ['Escape', 'Digit1', 'Digit7', 'ArrowUp', 'ShiftLeft', 'Comma', 'Period', 'Tab', 'MouseLeft'].every((k) => translate(m, k) === k);
    }));
  });
});

describe('sanitizeBindings (A1)', () => {
  it('gives the defaults for anything that is not an object', () => {
    for (const bad of [null, undefined, 5, 'x', [], true]) expect(sanitizeBindings(bad)).toEqual(DEFAULT_BINDINGS);
  });
  it('keeps valid bindings and repairs bad or repeated ones, always unique and allowed', () => {
    const b = sanitizeBindings({ dash: 'KeyJ', melee: 'KeyJ', punch: 'Escape', jump: 'KeyC', hop: 42 });
    expect(b.dash).toBe('KeyJ');
    expect(b.melee).not.toBe('KeyJ');
    expect(b.punch).toBe('KeyX');
    expect(valid(b)).toBe(true);
  });
  it('is valid for any input, including hostile keys', () => {
    fc.assert(fc.property(fc.dictionary(fc.constantFrom(...ids, '__proto__', 'constructor', 'junk'), fc.oneof(fc.constantFrom(...allowed), fc.string(), fc.integer(), fc.constant(null))), (raw) => valid(sanitizeBindings(raw))));
  });
  it('fills a conflict by giving the action a free key when its default is taken', () => {
    const b = sanitizeBindings({ moveUp: 'KeyF', melee: 'bad' }); // melee's default F is taken by moveUp
    expect(b.moveUp).toBe('KeyF');
    expect(b.melee).not.toBe('KeyF');
    expect(valid(b)).toBe(true);
  });
});

describe('labels', () => {
  it('write keys for people', () => {
    expect(keyLabel('KeyF')).toBe('F');
    expect(keyLabel('Space')).toBe('SPACE');
    expect(keyLabel('ShiftLeft')).toBe('SHIFTLEFT');
    expect(actionKeyLabel(rebind(DEFAULT_BINDINGS, 'dash', 'KeyJ'), 'dash')).toBe('J');
  });
});
