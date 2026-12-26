# Next.js and ESLint upgrade — design

Date: 2026-12-26
Size: small change (short design)

## Intent

Move relojito off Next.js 14.2.35, which no longer receives security fixes, onto the current
release, and get ESLint installed and running on a current version. Nothing user-visible should
change: timers, manual entries, history, stats, settings and Supabase login must work as before.

## Goals

- Next.js 16.x (latest 16.5.3 at time of writing) with React 19 and matching `@types/react*`.
- ESLint on a current major version, configured with `eslint-config-next` in flat config
  (`eslint.config.mjs`), runnable with `npm run lint`.

## Non-goals

- Fixing existing lint warnings/errors. Linting is installed, not enforced (user's decision).
  Findings are recorded, not fixed.
- Upgrading other dependencies (Tailwind 3, Vitest 2, Supabase) beyond what Next 16 / React 19 require.
- Adopting new Next features (Cache Components, React Compiler, etc.).

## Anti-goals

- Any behaviour change in the app, especially in auth/session refresh (middleware/proxy).
- A broken `npm run build` or `npm test` at the end of any step.

## Current state (relevant findings)

- Request APIs are already used asynchronously: `await cookies()` in `src/lib/supabase/server.ts`,
  `searchParams` typed as `Promise` and awaited in `history/page.tsx` and `login/page.tsx`.
- There is no ESLint config in the repo; `npm run lint` runs `next lint`, which Next 16 removes.
- `next.config.mjs` is empty; `middleware.ts` delegates to `src/lib/supabase/middleware.ts`.
- Node 26 / npm 12 locally; `package-lock.json` is the lockfile.

## Approaches

1. **Lint first, then jump straight to Next 16 (chosen).** Set up ESLint on Next 14 to get a
   baseline of existing findings, then upgrade 14 → 16 in one go with the official codemod.
   Separates pre-existing lint issues from upgrade regressions and avoids doing migration work twice.
2. **Stepwise 14 → 15 → 16.** Smaller jumps, but repeats install/test cycles, and the main 15
   breaking change (async request APIs) is already handled in this codebase.
3. **Upgrade Next first, set up lint afterwards.** Fewer steps, but lint findings from the
   upgrade and pre-existing ones get mixed together.

## Design

Work on a dedicated branch, one commit per step.

1. **ESLint baseline (on Next 14).** Add `eslint.config.mjs` using `eslint-config-next`
   (core-web-vitals + typescript), change the `lint` script to call `eslint` directly, and record
   the current findings in this folder or the plan (not fixed). Lint failing must not block steps.
2. **Next 16 + React 19.** Run the official upgrade codemod (`npx @next/codemod upgrade`),
   bump `next`, `eslint-config-next`, `react`, `react-dom`, `@types/react`, `@types/react-dom`,
   and ESLint to the version `eslint-config-next@16` supports. Apply required migrations,
   including `middleware.ts` → `proxy.ts`. Each step must pass `npm test`, `npm run build`, and a
   manual smoke test: log in, start/stop a timer, add a manual entry, open history and stats,
   change a setting.

## Left to the builder

- Exact ESLint major (whatever `eslint-config-next@16` peer-supports; 9 or 10).
- Whether Turbopack (default build in 16) needs any config; fall back to webpack only if it breaks.
- Handling any peer-dependency conflicts from `@supabase/ssr` or `@fortawesome` with React 19.
