# SPEC 6: Challenges (tasks)

Each task ends with `bash /projects/sandbox/.og-cli/verify.sh`.

- [x] 1. `challengeCode.ts` and `generateChallenge` (daily unchanged), with tests (R1, R2, R11).
- [x] 2. `shareLinks.ts` rules and the `shareFlow` change, with tests (R8).
- [x] 3. `SocialFeature` challenge runs: no daily record, replay, HUD label (R4, R7).
- [x] 4. `Game`: pending challenge, `runMode` challenge, start button, widened types (R5, R6).
- [x] 5. `ChallengeUi`: title banner, results button and box, copy, play now (R3, R5, R9).
- [x] 6. `main.ts` wiring and `players` in `opengame.json` (R5, R10).
- [x] 7. Browser verification: two-tab round trip, daily unpolluted, no own-address leak, offline (R1 to R11).
- [x] 8. Docs, findings, PR.

## Verified in a real browser (headless Chromium, two separate browser contexts, `opengame dev`)
- **Round trip:** sender A ended a run, got code `SMLQ83M7` (alphabet check passed) and a link; Copy put exactly that link on the clipboard. Friend B opened it: `og.invite.code` equalled the code, the banner read "A FRIEND'S CHALLENGE · CODE SMLQ83M7 · LOW GRAVITY", the start button played it, the pending code cleared on start.
- **Same world:** A (via "Play it now"), B, and B after AGAIN had identical seed, modifier, storm seed, cage seed and contract order.
- **Tags:** A's first run was `standard` on the board; B's challenge run and A's challenge run were `challenge` (board tags and `run_start` events); today's Daily was `daily`.
- **Daily untouched:** B's `chagy.social` was identical before and after a challenge run; a real Daily run recorded today's date and best.
- **No own-address leak:** sharing a Daily on OpenGame produced the image ("IMAGE SAVED"), made no clipboard write, and showed no link field.
- **Offline (plain server):** `?join=ABCD2345` ignored, no banner, no challenge button, a normal world.
- **Bad codes:** `abc`, `AB` and a 13-character code were not passed on by the SDK at all (code null). `AB-CD` was normalised by the SDK to `ABCD`, which is a valid code and was accepted.
- **Layout:** at 1280×720 and 1024×640 the save line and buttons are well above the sticky AGAIN button, and the open box is fully in view.

## Found by checking, fixed
- `opengame check` refused `players: { mode: "private", min: 1, max: 1 }` from the brief (`max` must be at least 2). Restored `auto`.
- The first results layout put the new button behind the sticky AGAIN button and the box below the visible area. Reordered the results screen (this also fixed the SPEC 3 save line being covered at 1024×640) and scrolled the box into view on open.

## Not verified here (needs a private preview, which needs the owner's approval)
- The real link `https://opengame.io/g/<id>?join=CODE` and how the hosted page hands the code to the game. Under `opengame dev` the link is the local page, and it carried the sender's own query string along (`debug=&og-dev-player=guest`), which the hosted link will not.
- That the share card really prints "YAWAZONE on OpenGame" (the rule is unit-tested; the image text was not read back).
- Sound and the first click on a touch screen (the page's Play press).
- Live co-op (the optional stretch) was not attempted.
