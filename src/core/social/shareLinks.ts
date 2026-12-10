/**
 * Where a shared link may point. Pure: no DOM.
 * On OpenGame the game runs on its own `*.opengame.gg` address (or a private preview's), and that address must never
 * be shared: opened in a tab it shows a "Play this game on OpenGame" page and the player loses what they were sent.
 * The only link to share is the one `og.invite.link` returns. So on OpenGame the old own-address link is dropped.
 */

/** What the card prints at the bottom on OpenGame, instead of the game's own address. */
export const OPENGAME_SITE_LABEL = 'YAWAZONE on OpenGame';

/**
 * True when this page is on OpenGame or might be: the SDK found a page (hosted) or its local mock (local), it has not
 * answered yet (starting), or the address itself is an OpenGame one. False only for a plain host with no OpenGame page,
 * and never for an OpenGame address, even if the SDK failed to start there.
 */
export function onOpenGame(mode: string, hostname: string): boolean {
  if (/(^|\.)opengame\.(gg|io)$/i.test(hostname)) return true;
  return mode !== 'offline';
}

/** The legacy "play this score" link built from the page's own address, or null on OpenGame. */
export function ownAddressLink(mode: string, origin: string, pathname: string, hostname: string, shareCode: string): string | null {
  return onOpenGame(mode, hostname) ? null : `${origin}${pathname}?c=${shareCode}`;
}

/** What a share card prints as the site: host and path off OpenGame, a fixed label on it. */
export function siteLabelFor(mode: string, host: string, hostname: string, pathname: string): string {
  if (onOpenGame(mode, hostname)) return OPENGAME_SITE_LABEL;
  const path = pathname.replace(/index\.html$/, '').replace(/\/$/, '');
  return `${host}${path}`;
}

/** True if `text` contains an OpenGame game address (`something.opengame.gg`), which must never be shared. */
export function leaksGameAddress(text: string): boolean {
  return /[a-z0-9-]+\.opengame\.gg/i.test(text);
}
