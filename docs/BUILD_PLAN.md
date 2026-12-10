# Development plan: Chronicle of CHAGY

This document tracks practical development work for the game. Update it as priorities change.

## Current focus

- Keep core game rules covered by unit and property-based tests.
- Maintain a playable production build and check performance across graphics tiers.
- Verify controls and layouts on desktop, phones and tablets.
- Keep asset sources and licence information current in `docs/ASSETS.md`.
- Keep the project status and known limitations documented in `docs/STATUS.md`.

## Development workflow

1. Review the relevant steering documents and specifications in `.kiro/` before making a substantial change.
2. Add or update tests alongside gameplay logic; keep `src/core/` independent of rendering libraries.
3. Run `npm test` and `npm run build` before publishing changes.
4. Check the game in a browser at desktop and mobile viewport sizes, and review console output.
5. Update the README and status documentation when player-facing behavior or project status changes.

## Technical priorities

- Complete unfinished world and mission systems only when their gameplay scope is clear.
- Improve performance and maintain the graphics quality options.
- Keep social and sharing features transparent about their local, unverified data.
- Break up oversized modules as related systems are changed.
