/**
 * The master volume rule. Two independent switches can silence the game: the player's own sound
 * toggle (saved) and the OpenGame page's mute button (never saved, set while the page says so).
 * Pure: no imports, no DOM.
 */
export const MASTER_LEVEL = 0.7;

/** Silent if either the player or the host page has muted the game. */
export function masterTarget(playerMuted: boolean, hostMuted: boolean): number {
  return playerMuted || hostMuted ? 0 : MASTER_LEVEL;
}
