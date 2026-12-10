# SPEC 5: OG Radio (design)

## Pieces
| File | Role |
|---|---|
| `src/core/radio/radioRules.ts` | Pure. `musicSuppressed(soundtrack, playing)`, `nowPlayingLine(track)`, `shouldOfferPlayAgain(...)`, `parseSoundtrack`, the YAWAZONE picker theme. No imports. |
| `src/platform/radioService.ts` | `createRadioService(radio, { storage })`, written against a `RadioLike` so tests pass a mock. Holds soundtrack choice, availability, now-playing, the Play again offer, and the picker lifecycle. It never calls `play()` except from `playAgain()`, which the UI calls from a click. |
| `src/platform/og.ts` | The one SDK import. Builds the real service from `radio` in `@opengamehq/sdk/radio`. |
| `src/ui/MusicUi.ts` | The Music overlay (soundtrack buttons, picker host, status), the now-playing line, the Play again button, and the title and pause buttons. |
| `src/audio/AudioEngine.ts` | A `musicGate` gain after the music bus. `setMusicSuppressed(b)` ramps it to 0 or 1. It is separate from the music bus because the engine's own ducking writes that bus's gain directly. |

## Behaviour
- **Availability:** `radio.available` and `radio.onChange` drive it. Buttons `#btn-music` (title) and `#btn-music2` (pause) are hidden unless available. Offline, in `opengame dev` and on a private preview without the radio they stay hidden.
- **Soundtrack:** two buttons in the panel, Original and OG Radio, saved as `chagy.soundtrack` = `original` or `radio`. Choosing OG Radio does not start anything and does not change the sound until the radio plays.
- **Silencing:** `musicSuppressed = soundtrack === 'radio' && state.playing && available`. The music gate follows it. If the radio pauses (the player, the page, a host mute) the Original music comes back. Sound effects are never touched.
- **Host mute:** `og.audio.onHostMute` feeds the service. On mute it remembers whether the radio was playing. On unmute, if it was playing and now is not and the soundtrack is OG Radio, the "PLAY AGAIN" button appears (bottom centre, pointer events on, also in the pause menu panel). Clicking it is the gesture that calls `radio.play()`. A `muted` or `gesture_required` answer is shown as a plain line and the button stays.
- **Now playing:** `nowPlayingLine(track)` uses `attribution`, strips control characters, and falls back to "title, station". Shown in the panel and in a small HUD line (bottom right) while playing. Credit is optional.
- **Keyboard:** the overlay element stops `keydown` from bubbling to the window (not `keyup`, which only clears keys), except Escape which a capture-phase listener turns into "close". So the picker's `P` never reaches the game's pause key.
- **Picker:** `mountPicker(host, { theme, title: 'Music' })`, destroyed on close and when the radio becomes unavailable. Theme: background `#070d14`, surface `#0e1a22`, text `#d8f6f2`, muted `#6b8a93`, accent `#19e3c9`, accentText `#05070d`, border `rgba(25,227,201,0.35)`, radius `2px`, font Rajdhani. These are the art-direction palette values.
- **Errors:** any radio call result with `ok: false` becomes a plain sentence via `friendlyMessage`.

## What can and cannot be tested here
The radio is `unavailable` outside OpenGame, so the SDK's real radio and picker cannot play or list anything locally. Verified here: the logic (unit tests with a mock radio), and in a real browser the wiring with a stand-in radio supplied only under `?debug` (overlay, picker mount and destroy, soundtrack choice, music silencing by reading the gain, now-playing, host mute and Play again, keyboard isolation, hidden when unavailable). Not verified here: the real picker with real stations and songs, real sound, `gesture_required` and `muted` from the real page, the site's player appearing. Those need a private preview, which needs the owner's approval.

## Risks
- `radio.available` may arrive after init. The service listens to `onChange`, so the buttons appear when it does.
- The picker draws in a shadow root. Its look is set by the theme and cannot be pixel-checked here except in its unavailable state (forced in `?debug&radio=force` for a screenshot).
