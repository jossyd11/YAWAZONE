# SPEC 8: Performance and resilience (requirements)

Source: `.kiro/steering/opengame-jam.md`, SPEC 8. Facts: `docs/PERF_BASELINE.md`.

The sandbox has no GPU (software rendering, about 1 fps), so frame rate cannot be measured here. Draw calls, geometry and texture counts, heap, bundle size and load behaviour can. Each requirement below says how it is verified here.

P1. THE SYSTEM SHALL record a "before" and an "after" in `docs/PERF_BASELINE.md` for bundle size, bytes to reach the title, draw calls per tier, and heap and resource counts over a long run. (Verified: scripts.)
P2. THE SYSTEM SHALL show a real loading bar while the title loads, driven by what has actually loaded and never moving backwards. (Verified: browser.)
P3. THE SYSTEM SHALL load heavy assets that the title does not need after the title is playable, and SHALL fall back to stand-ins until they arrive. (Verified: bytes to the title, browser.)
P4. THE SYSTEM SHALL keep code that the title does not need out of the first JavaScript download where that is possible without breaking offline play, and SHALL report the first-download size honestly against the project's 250 kB gzip budget. (Verified: build output.)
P5. THE SYSTEM SHALL offer Auto, High, Medium and Low graphics. Auto SHALL pick a tier from the device and lower it during play when the frame rate stays low. A manual choice SHALL never be changed by the game. (Verified: unit tests, browser.)
P6. THE SYSTEM SHALL cap, per tier, the numbers of bullets, decals and particles, and SHALL record a draw-call budget per tier. (Verified: unit tests, probe.)
P7. WHEN the WebGL context is lost, THE SYSTEM SHALL stop drawing, pause the run in any phase, tell the player, and after the context is restored rebuild its render targets and go on. After repeated losses it SHALL fall back to a lower tier. (Verified: browser with the WEBGL_lose_context extension.)
P8. THE SYSTEM SHALL pause a run when the tab is hidden and SHALL NOT draw or step while hidden. (Already true; verified: browser.)
P9. WHEN the window is resized, the device pixel ratio changes, or fullscreen is entered or left, THE SYSTEM SHALL resize its render targets once per frame at most. (Verified: browser.)
P10. THE SYSTEM SHALL NOT let any per-run collection grow without bound, and SHALL NOT keep dead enemies alive through lookup tables. (Verified: soak.)
P11. THE SYSTEM SHALL pass a soak of 30 minutes of game time with geometry, texture, program, scene-child and tracked-collection counts flat and JS heap growth under 1 MB per minute after warm-up. The soak steps the simulation without drawing, so it does not test GPU memory. (Verified: scripts/soak.cjs.)
P12. `index.html` SHALL stay uncompressed, `opengame check . --build` SHALL show no new finding, and the forbidden-content scan SHALL stay clean. (Verified: gate.)
