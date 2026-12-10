# SPEC 6: Social without servers, invite-link challenges (requirements)

Source: `.kiro/steering/opengame-jam.md`, SPEC 6; OpenGame multiplayer guide, "Invite links" and "Say how it is played".

Scope: async "Challenge a friend", with no server. Not in scope: live co-op over WebRTC or WebSocket (optional stretch, not attempted).

## Requirements (EARS)

R1. THE SYSTEM SHALL define a challenge code as 4 to 12 characters of `A-Z` and `0-9`, and codes the game creates SHALL leave out `0`, `O`, `1` and `I`.

R2. THE SYSTEM SHALL map a code deterministically to a run seed, a modifier, a contract order, a storm seed and a cage seed, so the same code gives the same start world on every device for the same game major version.

R3. WHEN a run ends on OpenGame, THE SYSTEM SHALL offer "Challenge a friend", showing `og.invite.link(code)`, or the bare code when that returns null, with a Copy button and a way to play the challenge now.

R4. IF the finished run was itself a challenge, THEN "Challenge a friend" SHALL offer that same code, so both players have the same seed.

R5. WHEN the game opens with a valid `og.invite.code`, THE SYSTEM SHALL start the Challenge variant with that code's seed when the player presses the title's start button, and SHALL show the code and its modifier on the title.

R6. THE SYSTEM SHALL tag a challenge run `mode: "challenge"` for the leaderboard and for run events, and SHALL tag today's Daily `mode: "daily"`, on the same board.

R7. THE SYSTEM SHALL NOT record a challenge run as a Daily run: not in the daily best, the played days or the weekly count.

R8. THE SYSTEM SHALL NEVER put the game's own `*.opengame.gg` address in a link, a share, a clipboard copy, or text printed on a share card. On OpenGame, the only link it shares is the one `og.invite.link` returns.

R9. IF the game is not on OpenGame (offline, any other host), THEN THE SYSTEM SHALL show no "Challenge a friend" button, and an unrecognised `og.invite.code` SHALL be ignored and the game SHALL start normally.

R10. THE SYSTEM SHALL NOT claim live multiplayer in `opengame.json`. (The brief suggested `players: { mode: "private", min: 1, max: 1 }`, but `opengame check` refuses it: `max` must be at least 2. So `players` stays `auto`.)

R11. THE SYSTEM SHALL keep the Daily mode unchanged: the same seed, modifier and timer for the same UTC date.

R12. THE SYSTEM SHALL pass `opengame check . --build` with no new finding and `scripts/forbidden-scan.mjs` with no hit.
