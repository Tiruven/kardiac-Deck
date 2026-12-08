# Phase 9: Polish (Accessibility, i18n, PWA, Capacitor)

Read `00-agent-rules.md` and `docs/SPEC.md` first. Implement phase 9 only.

## Goal
Make the platform production ready: accessible, translated, installable, fast.

## Packages you may touch
`apps/web`, `ui-cards`, `shared`, `apps/server` (minor), config files.

## Tasks
1. **Accessibility**: screen reader labels on every card and action, full keyboard play, focus order, four-colour deck, large-card mode, colourblind-safe suits, reduced motion, sound and haptics toggles, minimum tap target 44px, contrast AA.
2. **i18n**: complete English, French and Kreol (Morisien) strings for every screen, rules text, hints, how-to overlays and achievements. Flag machine-translated Kreol strings in a file so a native speaker can review them. Language switcher persisted per user.
3. **Layouts**: verify portrait, landscape, tablet and desktop for every game table. Safe area handling for notched phones.
4. **PWA**: manifest, icons, service worker, offline solo mode for solo-capable games, update prompt.
5. **Performance**: target 60 fps on mid-range phones, lazy load each game, code splitting, image and sound budgets, Lighthouse score above 90 for performance and accessibility.
6. **Sound and haptics**: card sounds, signal sounds, win and lose cues, volume slider, mute, haptics on supported devices.
7. **Capacitor**: wrap the web app for iOS and Android, configure splash, icons, deep links for invite links.
8. **Observability**: error reporting, basic analytics (privacy friendly, opt-out), server logs and health endpoint.
9. **Playwright end-to-end suite**: login, create room, play a full game per title with bots, reconnect, language switch.

## Acceptance
- Axe accessibility checks pass on all main screens.
- All strings come from i18n files (lint rule that fails on hardcoded text).
- App installs as PWA and solo games work in airplane mode.
- E2E suite green in CI.

## Out of scope
Async mode, cosmetics, new games.
