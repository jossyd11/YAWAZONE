import type { OgAvatar, PortraitSize } from '../platform/og';

/**
 * The player's OG portrait (pixel art, from OpenGame) in the HUD and on the results screen, and a source for the
 * player's own leaderboard row. The avatar is held in memory only. An image that cannot load (offline, blocked,
 * an unknown look) is hidden: no broken image and no message.
 *
 * The portrait is pixel art, so it is shown at its own size (64 px for the 64 px file), never stretched or squeezed.
 */
export class OgPortraits {
  private avatar: OgAvatar | null = null;
  private readonly targets: Array<{ img: HTMLImageElement; size: PortraitSize }>;

  constructor(
    private readonly urlFor: (avatar: OgAvatar | null, size: PortraitSize) => string | null,
    targets: ReadonlyArray<{ id: string; size: PortraitSize }> = [{ id: 'og-hud', size: 64 }, { id: 'og-end', size: 64 }],
  ) {
    this.targets = [];
    for (const t of targets) {
      const img = document.getElementById(t.id);
      if (!(img instanceof HTMLImageElement)) continue;
      img.hidden = true;
      img.addEventListener('load', () => { img.hidden = false; });
      img.addEventListener('error', () => { img.hidden = true; img.removeAttribute('src'); });
      this.targets.push({ img, size: t.size });
    }
  }

  /** The player's OG changed, or went away (null). */
  set(avatar: OgAvatar | null): void {
    this.avatar = avatar;
    for (const { img, size } of this.targets) {
      const url = this.urlFor(avatar, size);
      img.hidden = true; // shown again by its load event
      if (url) {
        img.crossOrigin = 'anonymous';
        img.src = url;
      } else {
        img.removeAttribute('src');
      }
    }
  }

  /** The address for another place that draws the player's head (the leaderboard row), or null. */
  url(size: PortraitSize): string | null {
    return this.urlFor(this.avatar, size);
  }
}
