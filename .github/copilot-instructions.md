# Reviewing pull requests in this repository

`@kazamap/react-maplibre-draw` is the React layer of a library for editing GeoJSON shapes on MapLibre GL JS: hooks
(`src/hooks`, which know nothing of the UI) and a default toolbar (`src/ui`), on top of the headless core
`@kazamap/draw` from npm. The playground (`playground/`) is the demo deployed to GitHub Pages. Every input, option and
rule users rely on is in `docs/guide.md`.

## What to look for, most important first

1. **Bugs.** Wrong results, crashes, events fired twice or not at all, the draw not destroyed or created twice across
   React re-renders, Strict Mode and option changes, stale closures over props, listeners or map layers left behind on
   unmount
2. **Silent failures.** Every refused operation must say why (`onReject`, `issues`, a `{ ok: false, reason }`
   result). The UI must show refusals, not swallow them
3. **The user owns the value (controlled).** The hooks and the toolbar never keep edits the caller did not accept;
   mutating the caller's GeoJSON in place is a bug
4. **The public API is frozen** in `api-report.md`. A change there must be additive; point out anything that removes
   or narrows an export, a prop, an option or a type
5. **Boundaries.** The hooks must not import from `src/ui`; the UI uses only the core's public API and `state`, never
   its internals. Anything the core already does is not rebuilt here
6. **Accessibility of the toolbar**: buttons have names, toggles say their state, everything works from the keyboard,
   both locales (`DRAW_LOCALE_JA` is Japanese on purpose) have every message
7. **Tests.** The hooks and the UI are tested in `src/**/*.test.tsx`, interactions on a real map in `e2e/`. A
   behaviour change without a test is worth a comment; so is a change of behaviour without a change of `docs/guide.md`

## Conventions (do not flag these as problems)

- Function names in PascalCase for plain functions as well as components are this repository's style; hooks start with
  `use`
- Everything is in English except the Japanese locale of the toolbar. Code comments explain the code as it is, not how
  it came to be
- Dependency versions are pinned exactly and are at least two weeks old on purpose

## Security

A separate workflow reviews security on the code without comments (`.github/workflows/security-review.yml`). Still
point out anything that loads or runs code from data, feeds data into `innerHTML`, `dangerouslySetInnerHTML` or URLs,
adds network requests, or widens the permissions of a workflow (releases use npm trusted publishing: `id-token: write`
must never be reachable from a pull request).
