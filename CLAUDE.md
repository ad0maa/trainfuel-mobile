# CLAUDE.md

## Design system — Cyan Steel

TrainFuel's visual design system ("Cyan Steel") lives in [`docs/design-system/`](docs/design-system/README.md).
It's shared with the web app (`trainfuel-cedar`) and is the source of truth for
colors, typography, spacing, radii, elevation, and component styling.

- `docs/design-system/README.md` — full spec, including the "Applying to mobile" section.
- `docs/design-system/tokens/tailwind.config.js` — drop-in replacement for this repo's `tailwind.config.js` (semantic color tokens, light/dark).
- `docs/design-system/tokens/MAPPING.md` — maps current raw Tailwind classes (`bg-blue-600`, `text-gray-500`…) to the new semantic tokens (`bg-accent`, `text-muted`…).
- `docs/design-system/tokens/tokens.json` — machine-readable source of truth for every value.
- `docs/design-system/design_files/*.dc.html` — high-fidelity HTML references (not production code — for visual reference only).

**Status:** not yet applied to this repo — web (`trainfuel-cedar`) was implemented
first. When picking this up: replace `tailwind.config.js` with the tokens version,
follow `MAPPING.md` to swap raw Tailwind classes for semantic ones across
`src/app/**`, load IBM Plex Sans/Mono via `@expo-google-fonts`, and build the
calorie ring with `react-native-svg` (see README for details — RN has no native
conic-gradient support).
