# SPEC 5: OG Radio (tasks)

Each task ends with `bash /projects/sandbox/.og-cli/verify.sh`.

- [x] 1. `src/core/radio/radioRules.ts` and tests (R3, R6, R7, R8).
- [x] 2. `src/platform/radioService.ts` and tests with a mock radio (R2 to R8, R10).
- [x] 3. `og.ts` wiring of the real radio; isolation test stays green (R1).
- [x] 4. `AudioEngine.musicGate` and `setMusicSuppressed` (R6, R11).
- [x] 5. `MusicUi`: overlay, buttons, now-playing line, Play again, keyboard isolation (R1, R2, R5, R8, R9).
- [x] 6. Wire `main.ts`, host mute, and the `?debug` stand-in seam (R4, R5, R7).
- [x] 7. Browser verification with the stand-in radio, plus unavailable in dev and offline (R1 to R11).
- [x] 8. Docs, findings, PR; list what needs a private preview.

## Verified in a real browser (headless Chromium, software GL)
- **Unavailable (real SDK radio, under `opengame dev` and on a plain server):** `radio.available` false, both Music buttons hidden, overlay hidden, music gate open (1), no now-playing line, no page errors.
- **Stand-in radio (available):** buttons appear. `play()` was called 0 times through start-up, choosing OG Radio, closing and reopening the screen, host mute and host unmute. The picker is mounted with the YAWAZONE theme and the title Music, destroyed on close (1 destroy), mounted fresh on reopen (2 mounts), and destroyed when the radio stops being offered while the screen is open. Focus returns to the button that opened it.
- **Soundtrack:** OG Radio saved as `chagy.soundtrack` = `radio`; with it chosen and the radio playing the music gate is 0, when the radio pauses it is 1 again, choosing Original while it plays keeps it at 1. The only radio-related thing stored is that one key.
- **Now playing:** the attribution line shows in the HUD and the panel while playing, and is hidden when not.
- **Keyboard:** with focus in the picker, `p P n s r - = / space` all landed in its search box (`pPnsr-=/`); with focus on Close, `p` and `KeyP` did nothing. The game stayed paused. Escape closed the screen and left the game paused; a second Escape resumed it.
- **Host mute:** playing, then mute, pause, unmute: 0 extra `play()` calls and "PLAY RADIO AGAIN" appeared. A refused `muted` answer keeps the button and shows a plain line. A later click starts it, the button hides and the music gate closes.
- **Real SDK picker, drawn for a look:** it mounts and destroys cleanly, takes the teal accent, dark panel and "Music" title, and shows its own "plays when this game runs on OpenGame" note.

## Not verified here (needs a private preview, which needs the owner's approval)
- Real stations, songs, search, genres and sound from OG Radio.
- Real `gesture_required` and `muted` answers from the OpenGame page; that muting the game on OpenGame really pauses the radio; the site's player appearing.
- That `og.audio.onHostMute` fires on the real page (the local mock never emits it; the wiring is checked by calling the service directly).
- That the picker's keys behave as documented inside the real picker (its shadow DOM). The overlay stops them at its edge either way.
- Optional dynamic radio duck for boss moments: not built.
