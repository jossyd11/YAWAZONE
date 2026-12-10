/**
 * The one place the game imports the OpenGame SDK. Everything else uses `ogService` from here
 * (or the types from `./ogService`). A test fails if another file under `src/` imports the SDK.
 */
import { og } from '@opengamehq/sdk';
import { portraitUrl, readAvatar, watchAvatar, type Avatar } from '@opengamehq/sdk/avatar';
import { radio } from '@opengamehq/sdk/radio';
import manifest from '../../opengame.json';
import { createOgService, type SdkLike } from './ogService';
import { createRadioService, type RadioLike, type RadioService } from './radioService';
import { RADIO_THEME } from '../core/radio/radioRules';

const sdk: SdkLike = og;

/** Not started until `main.ts` calls `ogService.start()` after the game has built its first frame. */
export const ogService = createOgService(sdk, {
  // Vite does not copy opengame.json into dist/, so hand it to the local mock for board settings.
  manifest,
  search: typeof location === 'undefined' ? '' : location.search,
});

export type { GamePlayer, OgMode, OgResult, OgService } from './ogService';

/** The player's OG, as the SDK names its parts. Held in memory only: never stored, logged or sent anywhere. */
export type OgAvatar = Avatar;

/** The sizes OpenGame serves a portrait at. Draw them at 1x or a whole multiple, since they are pixel art. */
export type PortraitSize = 64 | 128 | 256 | 512;

/**
 * Calls `listener` with the player's OG now, and again only when the look or outfit changes (a guest signing in,
 * switching account, or signing out, which gives null). A guest, a preview and an older runtime give null.
 */
export function watchPlayerAvatar(listener: (avatar: OgAvatar | null) => void): () => void {
  return watchAvatar(og, listener);
}

/** The head portrait for the dark UI, or null when there is no OG. The address names a look, not a player. */
export function ogPortraitUrl(avatar: OgAvatar | null | undefined, size: PortraitSize): string | null {
  return portraitUrl(avatar, { size, theme: 'dark' });
}

/** Reads a recipe pair into parts. For checks and the debug hook only: the game gets its OG from `watchPlayerAvatar`. */
export function parseAvatar(recipe: { look?: string; character?: string } | null | undefined): OgAvatar | null {
  return readAvatar(recipe as never);
}

export type { RadioService, RadioView } from './radioService';

/**
 * OG Radio for the game. The OpenGame page plays the music; outside OpenGame (`opengame dev`, offline, any other
 * host) the radio is unavailable and the service says so. Pass another source only to test.
 * Saves one thing: the player's soundtrack choice.
 */
export function createGameRadio(source: RadioLike = radio): RadioService {
  return createRadioService(source, { storage: typeof localStorage === 'undefined' ? null : localStorage });
}

/** Check hook for `?debug` only: draws the SDK's real picker, which outside OpenGame shows its unavailable state. */
export function mountPickerForCheck(element: HTMLElement): { destroy(): void } {
  return radio.mountPicker(element, { theme: RADIO_THEME, title: 'Music' });
}
