# SPEC 5: OG Radio (requirements)

Source: `.kiro/steering/opengame-jam.md`, SPEC 5; OpenGame guide "Let players listen to OG Radio in your game" and `radio.d.ts` / `radio-picker.d.ts` in the SDK.

The OpenGame page plays the music. The game sends play, pause and skip and hears back what is playing. The radio works only on an OpenGame page: under `opengame dev`, offline and anywhere else it answers `unavailable`.

## Requirements (EARS)

R1. THE SYSTEM SHALL provide a "Music" panel reachable from the title menu and the pause menu, containing the SDK's `radio.mountPicker(el, { theme })` themed to YAWAZONE's palette.

R2. WHEN the Music panel closes, THE SYSTEM SHALL call the picker's `destroy()`, and SHALL mount a fresh picker each time it opens.

R3. THE SYSTEM SHALL offer a soundtrack choice of **Original** (the default) or **OG Radio**, and SHALL save only that choice.

R4. THE SYSTEM SHALL NOT start the radio by itself: not at load, not on choosing OG Radio, not on a timer, not on a game event. Only the player's own click or key press in the picker or on "Play again" starts it.

R5. WHEN `radio.available` is false, THE SYSTEM SHALL hide the Music buttons and the panel, and SHALL keep playing the Original music.

R6. WHILE the soundtrack is OG Radio and the radio is playing, THE SYSTEM SHALL silence the game's own music, and sound effects SHALL keep playing. WHEN the radio is not playing, the Original music SHALL be heard.

R7. WHEN the player mutes the game on OpenGame (`og.audio.onHostMute`), THE SYSTEM SHALL not ask the radio to make sound. WHEN the game is unmuted and the radio had been playing before the mute and is no longer playing, THE SYSTEM SHALL offer "Play again".

R8. WHEN the radio is playing a song, THE SYSTEM SHALL show a now-playing line from the song's `attribution`, and SHALL hide it when nothing is playing.

R9. WHILE the Music panel is open, THE SYSTEM SHALL keep keyboard input from reaching the game, so the picker's keys (`/`, Space, N, P, S, R, `-`, `=`) never pause, resume or move the game. Escape SHALL close the panel.

R10. IF a radio call fails, THEN THE SYSTEM SHALL show a short plain sentence and keep the game playable. No error code SHALL be shown.

R11. THE SYSTEM SHALL NOT change the game's own audio when the radio is unavailable or the soundtrack is Original.

R12. THE SYSTEM SHALL pass `opengame check . --build` with no new finding and `scripts/forbidden-scan.mjs` with no hit.

Optional, not built unless asked: dynamic radio duck for boss moments.
