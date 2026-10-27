# Laya Connector

TanStack Start + rsbuild + MUI v9, scaffolded with the `ui-bootstrap` skill. Visual system: the repository's `DESIGN.md`, generated into `@laya/tokens` (`pnpm contracts`) and mapped to MUI in `src/global/theme.ts`. Data comes only from the portal API (`@laya/contracts`); presentation rules live there too, not in views.

- Components follow Atomic Design (https://atomicdesign.bradfrost.com/chapter-2/): `src/components/atoms/<Name>/`, `molecules/<Name>/`, `organisms/<Name>/`. MUI primitives are the base atoms; our atoms wrap one element or control, molecules group a few atoms with one job, organisms are distinct sections of the interface. A component lives at the level of the most complex thing it renders, and imports only point downward. Install more with the skill: `ui-bootstrap add <name>`.
- Views (Atomic Design's pages) live in `src/views/<Name>/` (`<Name>.tsx`, `.style.ts`, `.data.ts`) and compose components plus view-specific markup. Route files in `src/routes/` only bind a view.
- Navigation: `TABS` in `src/routes/__root.tsx` (header tabs, DESIGN.md's tab-link), added after the route exists. Past four or five sections, switch to the skill's `sidebar`.
- Editor logic (draft, validation, import/export, reducer) lives in `@laya/contracts` `questions.ts`, shared with mobile; views only render it.
- Styling: MUI + emotion only (`styled` in `*.style.ts`, theme tokens). No Tailwind, no hex outside `theme.ts`.
- Done means `ui-bootstrap check` passes and the screen was looked at at 1440 and 390. `ui-bootstrap shot` serves the build without `/api`, so shoot through the portal instead: run `bin/laya_portal.py` and point the skill's `scripts/shot-runner.mjs` at it.
