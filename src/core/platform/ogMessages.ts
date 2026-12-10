/**
 * Plain sentences for every error code the OpenGame SDK documents. The player never sees a code,
 * a reason string or a stack: the game shows one of these short lines and keeps playing.
 * Pure: no imports, no DOM.
 */

const MESSAGES = {
  unavailable: 'That is not available here. Keep playing.',
  invalid_event: 'Keep playing.',
  rate_limited: 'Too many requests. Try again in a minute.',
  invalid_board: 'Score not saved. Keep playing.',
  board_unavailable: 'Score not saved. Keep playing.',
  invalid_score: 'Score not saved. Keep playing.',
  invalid_meta: 'Score not saved. Keep playing.',
  invalid_run: 'Score not saved. Keep playing.',
  invalid_limit: 'Could not load the list. Keep playing.',
  invalid_query: 'Could not load the list. Keep playing.',
  invalid_manifest: 'Score not saved. Keep playing.',
  gesture_required: 'Click or press a key to start that.',
  muted: 'The game is muted on this page.',
  not_found: 'That could not be found.',
  invalid_request: 'Something went wrong. Keep playing.',
  invalid_achievement: 'Something went wrong. Keep playing.',
  achievement_unavailable: 'Something went wrong. Keep playing.',
  unavailable_in_preview: 'That is not available in a preview.',
  network: 'No connection. Keep playing.',
  cancelled: 'Cancelled.',
  timeout: 'That took too long. Keep playing.',
  session_changed: 'Your player changed. Try again.',
  disposed: 'Something went wrong. Keep playing.',
  invalid_response: 'Something went wrong. Keep playing.',
  busy: 'Please wait a moment and try again.',
} as const;

/** Every code the SDK documents (its AGENTS.md error catalogue, SDK 0.5.1). */
export type OgErrorCode = keyof typeof MESSAGES;

export const OG_ERROR_CODES = Object.keys(MESSAGES) as OgErrorCode[];

/** Shown for a code this list does not know, such as one a later SDK adds. */
export const GENERIC_MESSAGE = 'Something went wrong. Keep playing.';

/** What the player reads for an SDK error code. Never returns the code itself. */
export function friendlyMessage(code: unknown): string {
  if (typeof code !== 'string') return GENERIC_MESSAGE;
  return Object.prototype.hasOwnProperty.call(MESSAGES, code) ? MESSAGES[code as OgErrorCode] : GENERIC_MESSAGE;
}
