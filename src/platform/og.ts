/**
 * The one place the game imports the OpenGame SDK. Everything else uses `ogService` from here
 * (or the types from `./ogService`). A test fails if another file under `src/` imports the SDK.
 */
import { og } from '@opengamehq/sdk';
import manifest from '../../opengame.json';
import { createOgService, type SdkLike } from './ogService';

const sdk: SdkLike = og;

/** Not started until `main.ts` calls `ogService.start()` after the game has built its first frame. */
export const ogService = createOgService(sdk, {
  // Vite does not copy opengame.json into dist/, so hand it to the local mock for board settings.
  manifest,
  search: typeof location === 'undefined' ? '' : location.search,
});

export type { GamePlayer, OgMode, OgResult, OgService } from './ogService';
