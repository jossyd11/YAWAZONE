/**
 * The rules for OG Radio in YAWAZONE. Pure: no imports, no DOM.
 * The OpenGame page plays the radio. The game decides only which soundtrack it prefers and when its own music
 * should be quiet.
 */

export type Soundtrack = 'original' | 'radio';

/** The only radio-related thing saved on the device: which soundtrack the player picked. */
export const SOUNDTRACK_KEY = 'chagy.soundtrack';

/** Anything but a saved `radio` is the Original soundtrack, which is the default. */
export function parseSoundtrack(v: unknown): Soundtrack {
  return v === 'radio' ? 'radio' : 'original';
}

/**
 * The game's own music is silent only while the player has chosen OG Radio, the page offers it, and it is
 * playing. When the radio pauses for any reason the Original music comes back. Sound effects are never touched.
 */
export function musicSuppressed(soundtrack: Soundtrack, available: boolean, playing: boolean): boolean {
  return soundtrack === 'radio' && available && playing;
}

export interface TrackLike {
  title?: unknown;
  stationName?: unknown;
  attribution?: unknown;
}

const MAX_LINE = 90;

function clean(v: unknown): string {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * The now-playing line: the song's own `attribution` if it has one, else "title, station". Control characters are
 * removed and the line is cut at 90 characters. Null when there is nothing to say. Crediting the music is optional.
 */
export function nowPlayingLine(track: TrackLike | null | undefined): string | null {
  if (!track) return null;
  const attribution = clean(track.attribution);
  const title = clean(track.title);
  const station = clean(track.stationName);
  const line = attribution || (title && station ? `${title}, ${station}` : title || station);
  if (!line) return null;
  return line.length > MAX_LINE ? `${line.slice(0, MAX_LINE - 1).trimEnd()}\u2026` : line;
}

export interface PlayAgainInput {
  soundtrack: Soundtrack;
  available: boolean;
  /** The radio was playing when the page muted the game. */
  wasPlayingBeforeMute: boolean;
  hostMuted: boolean;
  playing: boolean;
}

/** After the page un-mutes the game, offer to start the radio again if it was playing and now is not. */
export function shouldOfferPlayAgain(i: PlayAgainInput): boolean {
  return i.soundtrack === 'radio' && i.available && i.wasPlayingBeforeMute && !i.hostMuted && !i.playing;
}

/** The picker's colours: the art-direction palette in `.kiro/steering/art-direction.md`. */
export const RADIO_THEME = {
  background: '#070d14',
  surface: '#0e1a22',
  text: '#d8f6f2',
  muted: '#6b8a93',
  accent: '#19e3c9',
  accentText: '#05070d',
  border: 'rgba(25,227,201,0.35)',
  radius: '2px',
  font: "'Rajdhani', 'Segoe UI', system-ui, sans-serif",
} as const;
