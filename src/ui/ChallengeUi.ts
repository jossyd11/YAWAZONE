import { generateCode, isJoinCode } from '../core/social/challengeCode';
import { modName } from '../i18n/strings';
import type { OgService } from '../platform/ogService';

/** What this UI needs from the game. */
export interface ChallengeHost {
  /** The challenge a friend's code stands for: only its modifier is shown. */
  previewChallenge(code: string): { modifierId: string };
  setPendingChallenge(code: string | null): void;
  startChallenge(code: string): void;
}

const MSG_COPIED = 'COPIED';
const MSG_COPY_BY_HAND = 'COPY IT FROM THE BOX';
const MSG_LINK_READY = 'SEND THIS LINK TO A FRIEND. THEY PLAY THE SAME WORLD.';
const MSG_CODE_ONLY = 'SEND THIS CODE TO A FRIEND.';

/** A random 32-bit value from the browser's own generator. */
function random32(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

/**
 * Async challenges, no server. Two halves:
 * - Joining: a friend's invite code (from `og.invite.code`) is shown on the title with its modifier, and the title's
 *   start button plays it.
 * - Sending: "Challenge a friend" on the results screen shows a code and the OpenGame invite link (`og.invite.link`),
 *   or only the code when there is no link. The game's own `*.opengame.gg` address is never shown or copied.
 * The code is a seed, not a secret. Nothing is stored.
 */
export class ChallengeUi {
  private readonly banner = document.getElementById('challenge-banner');
  private readonly button = document.getElementById('btn-challenge') as HTMLButtonElement | null;
  private readonly box = document.getElementById('challenge-box');
  private readonly codeEl = document.getElementById('challenge-code');
  private readonly linkEl = document.getElementById('challenge-link') as HTMLInputElement | null;
  private readonly copyBtn = document.getElementById('challenge-copy') as HTMLButtonElement | null;
  private readonly playBtn = document.getElementById('challenge-play') as HTMLButtonElement | null;
  private readonly status = document.getElementById('challenge-status');
  /** The code for the run that just ended. */
  private code: string | null = null;
  /** What Copy copies: the invite link, or the bare code. */
  private shareText = '';

  constructor(
    private readonly og: Pick<OgService, 'mode' | 'invite'>,
    private readonly host: ChallengeHost,
    private readonly random: () => number = random32,
  ) {
    this.button?.addEventListener('click', () => this.toggleBox());
    this.copyBtn?.addEventListener('click', () => void this.copy());
    this.playBtn?.addEventListener('click', () => { if (this.code) this.host.startChallenge(this.code); });
  }

  /** The challenge a friend sent: show it on the title. Ignores a code the game cannot read, so play starts normally. */
  joinFromInvite(): void {
    const code = this.og.invite.code();
    if (!isJoinCode(code)) return;
    this.host.setPendingChallenge(code);
    if (!this.banner) return;
    const twist = modName(this.host.previewChallenge(code).modifierId);
    this.banner.textContent = `A FRIEND'S CHALLENGE · CODE ${code} · ${twist}`;
    this.banner.hidden = false;
  }

  /** A run began: the banner and the last box are done with. */
  runStarted(): void {
    if (this.banner) this.banner.hidden = true;
    this.hideBox();
    if (this.button) this.button.hidden = true;
    this.code = null;
  }

  /** A run ended. If it was a challenge, the same code is offered; otherwise a new one is made. */
  runEnded(info: { challengeCode: string | null }): void {
    this.hideBox();
    this.code = info.challengeCode ?? generateCode(this.random);
    if (this.button) this.button.hidden = !this.available();
  }

  /** Challenges need OpenGame to send a link through: not offline. */
  private available(): boolean {
    return this.og.mode === 'hosted' || this.og.mode === 'local';
  }

  private hideBox(): void {
    if (this.box) this.box.hidden = true;
    if (this.status) this.status.textContent = '';
  }

  private toggleBox(): void {
    if (!this.box || !this.code) return;
    if (!this.box.hidden) return this.hideBox();
    const link = this.og.invite.link(this.code);
    this.shareText = link ?? this.code;
    if (this.codeEl) this.codeEl.textContent = this.code;
    if (this.linkEl) {
      this.linkEl.hidden = !link;
      this.linkEl.value = link ?? '';
    }
    if (this.copyBtn) this.copyBtn.textContent = link ? 'COPY LINK' : 'COPY CODE';
    if (this.status) this.status.textContent = link ? MSG_LINK_READY : MSG_CODE_ONLY;
    this.box.hidden = false;
    // the results panel scrolls and its AGAIN button is sticky, so bring the box to the middle of the view
    this.box.scrollIntoView({ block: 'center' });
    this.copyBtn?.focus({ preventScroll: true });
  }

  private async copy(): Promise<void> {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(this.shareText);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (ok) {
      if (this.status) this.status.textContent = MSG_COPIED;
      return;
    }
    // the browser refused: select the text so the player can copy it by hand
    const field = this.linkEl && !this.linkEl.hidden ? this.linkEl : null;
    field?.select();
    if (this.status) this.status.textContent = MSG_COPY_BY_HAND;
  }
}
