# SPEC 4: Characters, the player's OG (requirements)

Source: `.kiro/steering/opengame-jam.md`, SPEC 4; OpenGame guides "Draw the player's OG" and "Avatar style spec" (`AVATAR-SPEC.md` in the SDK package).

Scope: the OG as a 2D portrait (HUD, results, own leaderboard row) and as a 3D companion that follows CHAGY, drawn in the game's own style. Out of scope: replacing CHAGY's body with the OG (see design, "Companion, not skin").

## Requirements (EARS)

R1. WHEN the player is signed in with an OG, THE SYSTEM SHALL show their portrait (`portraitUrl`, pixel art, whole-number scale) in the HUD, on the results screen and on their own leaderboard row.

R2. IF the portrait fails to load or the player has no OG, THEN THE SYSTEM SHALL hide the portrait and show no broken image and no message.

R3. WHEN the player has an OG, THE SYSTEM SHALL offer a "Your OG" companion that follows CHAGY, drawn from the recipe as a 3D figure lit by the scene's own lights, with a YAWAZONE team marker.

R4. THE SYSTEM SHALL keep what makes it an OG: the head is the broadest part and about 40% of the figure's height, the head's outline and colour, eyes as the face, neck and mittens in the head's colour, and the outfit in its chosen colours. THE SYSTEM SHALL NOT alter the head, colours or accessories.

R5. IF an unknown part arrives, THEN THE SYSTEM SHALL draw the spec's default for that part and keep the rest. IF there is no OG (guest, preview, older runtime), THEN THE SYSTEM SHALL show no companion and no OG controls.

R6. THE SYSTEM SHALL NOT store the recipe, or anything built from it, in local storage, saves, events or any server, and SHALL NOT send it to other players. The only thing saved is the player's on/off choice for the companion.

R7. THE SYSTEM SHALL rebuild the companion only when the look or outfit changes, and dispose of the old model's geometries, materials and textures.

R8. THE SYSTEM SHALL load the OG model code and its data only when a player has an OG, after the title is playable, and SHALL NOT add it to the initial download.

R9. THE SYSTEM SHALL animate the companion while CHAGY moves (stride, bob, lean) without a pinched waist and without frame-to-frame jitter, and SHALL show it only during a run when CHAGY is on foot and alive.

R10. THE SYSTEM SHALL let the player turn the companion on or off from the title and pause menus, reachable by mouse and keyboard.

R11. THE SYSTEM SHALL NOT change gameplay: the companion has no collision, takes no damage, draws no enemy fire and has no effect on score.

R12. THE SYSTEM SHALL pass `opengame check . --build` with no new finding and `scripts/forbidden-scan.mjs` with no hit.
