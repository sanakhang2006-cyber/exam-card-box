---
inclusion: always
---

# The Haunted Archive: theme rules

Apply these rules to every page and component in the app.

## Palette
- Background: `#080707`
- Accent (blood red): `#8B0000`. Use it for buttons, borders, glows and rules. Do not use it for text on the dark background (contrast is too low). Put antique-white text on it instead.
- Secondary: burgundy (`#4A0E1A`) and charcoal (`#1C1A1A`, `#2A2626`)
- Text: antique white (`#E8DCC0`). Dimmed text: `#B8AB8F`.

## Typography
- Headings: gothic serif stack, for example `"Cinzel", "Trajan Pro", "Palatino Linotype", Georgia, serif`.
- Body text: readable modern sans-serif, `system-ui, "Segoe UI", Roboto, sans-serif`.

## Reading areas
- Notes, quiz and cheat sheet sit on parchment cards (`#EFE3C6` background) with dark text (`#1E1A14`). Contrast must be at least 4.5:1.
- Keep the existing 4.5:1 minimum for all text elsewhere too.

## Effects and assets
- CSS-only effects (gradients, keyframes, filters). No heavy animation or graphics libraries.
- Every animation must be disabled or reduced under `@media (prefers-reduced-motion: reduce)`.
- No copyrighted assets (images, fonts, music, film or game references).
- No audio.
- Use glitch and flicker effects sparingly.

## Responsiveness
- Layouts work from 360 px to 1440 px wide, with no horizontal scrolling.
