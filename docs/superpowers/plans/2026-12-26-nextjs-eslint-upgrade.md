# Next.js and ESLint Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade relojito from Next.js 14.2.35 / React 18 / ESLint 8 (unconfigured) to Next.js 16 / React 19 with a working, non-enforced ESLint flat config.

**Architecture:** Two sequential tasks on one branch. Task 1 sets up ESLint on the current Next 14 stack and records a baseline of findings. Task 2 upgrades Next, React and ESLint together with the official codemod and verifies the app still behaves identically.

**Tech Stack:** Next.js (App Router), React, TypeScript 5, Supabase SSR, Vitest 2, ESLint flat config, npm (`package-lock.json`).

**Spec:** `docs/superpowers/specs/2026-12-26-nextjs-eslint-upgrade-design.md`

## Global Constraints

- Target: `next` 16.x (latest 16.5.3), `eslint-config-next` matching `next` exactly, `react`/`react-dom` ^19, `@types/react`/`@types/react-dom` ^19.
- ESLint: whatever major `eslint-config-next@16` supports (peer `eslint >=9.0.0`); try 10, fall back to 9 if any bundled plugin rejects it.
- Lint is installed, not enforced: do not fix lint findings; a failing `npm run lint` never blocks a task.
- No other dependency upgrades beyond what Next 16 / React 19 force (Tailwind 3, Vitest 2, Supabase stay).
- No behaviour change, especially in auth/session refresh.
- Every task ends with `npm test` and `npm run build` passing.
- Work on branch `chore/nextjs-16-upgrade` (currently on `main`); one commit per task.

## Review Focus

1. **Session refresh after the middleware → proxy rename** — a logged-out user hitting `/dashboard` must still be redirected to `/login`, and a logged-in user's session must survive a reload. Covered by the manual smoke test in Task 2, Step 7.
2. **Static assets excluded from proxy** — the matcher regex in `middleware.ts` must carry over unchanged so `icon.svg` and images are not routed through Supabase. Task 2, Step 7 checks the favicon loads while logged out.
3. **Server Actions with `revalidatePath`** (`src/app/actions/*.ts`) — starting/stopping a timer and saving a manual entry must still refresh dashboard and history. Task 2, Step 7.
4. **`searchParams` pages** (`history/page.tsx?page=N`, `login/page.tsx?message=…`) — pagination and login messages still render. Task 2, Step 7.
5. **React 19 peer conflicts** (`@supabase/ssr`, `@fortawesome/fontawesome-free`) — `npm install` must succeed without `--force`/`--legacy-peer-deps`. Task 2, Step 3.

---

### Task 1: ESLint baseline on Next 14

**Files:**
- Create: `eslint.config.mjs`
- Create: `docs/superpowers/plans/2026-12-26-lint-baseline.txt`
- Modify: `package.json` (`lint` script, devDependency `@eslint/eslintrc`)

**Interfaces:**
- Produces: `npm run lint` runs `eslint .`; `eslint.config.mjs` exists at repo root (Task 2 rewrites its body).

- [ ] **Step 1: Create the branch**

Run: `git switch -c chore/nextjs-16-upgrade`

- [ ] **Step 2: Install the flat-config compat shim**

`eslint-config-next@14` only ships legacy (`.eslintrc`) configs, so ESLint 8.57's flat config must load it through `FlatCompat`.
Run: `npm install -D @eslint/eslintrc`

- [ ] **Step 3: Write `eslint.config.mjs`**

Use `FlatCompat` (with `baseDirectory: import.meta.dirname`) to extend `next/core-web-vitals` and `next/typescript`. Add a top-level `ignores` entry for `.next/`, `node_modules/`, `HTML_from_stitch/`, `CLAUDE-SECURITY-*/`, `next-env.d.ts`.

- [ ] **Step 4: Point the script at ESLint**

In `package.json`: `"lint": "eslint ."`

- [ ] **Step 5: Run lint and record the baseline**

Run: `npm run lint > docs/superpowers/plans/2026-12-26-lint-baseline.txt 2>&1; tail -3 docs/superpowers/plans/2026-12-26-lint-baseline.txt`
Expected: ESLint runs to completion and prints a problem summary (or nothing). A config/load error is a FAIL; lint findings are not.

- [ ] **Step 6: Verify nothing else changed**

Run: `npm test && npm run build`
Expected: all Vitest suites pass; build succeeds.

- [ ] **Step 7: Commit**

```bash
git add -- eslint.config.mjs package.json package-lock.json docs/superpowers/plans/2026-12-26-lint-baseline.txt
git commit -m "chore: set up ESLint flat config and record lint baseline"
```

---

### Task 2: Upgrade to Next.js 16 and React 19

**Files:**
- Modify: `package.json`, `package-lock.json`
- Rename: `middleware.ts` → `proxy.ts` (export renamed `middleware` → `proxy`; `config.matcher` unchanged)
- Modify: `eslint.config.mjs` (native flat config, no compat shim)
- Modify: `next-env.d.ts`, `tsconfig.json` only if the codemod/build rewrites them
- Possibly modify: any file the codemod touches (review its diff)

**Interfaces:**
- Consumes: `eslint.config.mjs` and `lint` script from Task 1.
- Produces: `proxy(request: NextRequest)` in `proxy.ts`, still returning `updateSession(request)` from `@/lib/supabase/middleware` (that file keeps its name).

- [ ] **Step 1: Run the official upgrade codemod**

Run: `npx @next/codemod@latest upgrade latest`
Accept the React 19 upgrade and the suggested codemods (including middleware → proxy). Review `git diff` and revert any change unrelated to the upgrade.

- [ ] **Step 2: Make sure the versions match the Global Constraints**

Run: `npm ls next react react-dom eslint-config-next @types/react --depth=0`
Expected: `next@16.x`, `eslint-config-next` same version, `react@19.x`, `react-dom@19.x`, `@types/react@19.x`. Fix with `npm install` if not.

- [ ] **Step 3: Upgrade ESLint and drop the shim**

Run: `npm install -D eslint@^10 && npm uninstall @eslint/eslintrc`
If `npm install` reports a peer conflict from an `eslint-config-next` plugin, use `eslint@^9` instead. Must succeed without `--force` / `--legacy-peer-deps` (same for any React 19 peer conflict; if one is unavoidable, stop and report it).

- [ ] **Step 4: Rewrite `eslint.config.mjs` as native flat config**

Import `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript` directly (they are flat-config arrays in v16), spread them, and keep the same `ignores` as Task 1.

- [ ] **Step 5: Confirm `proxy.ts`**

`proxy.ts` exports `async function proxy(request: NextRequest)` returning `updateSession(request)`, with the exact same `config.matcher` string as the old `middleware.ts`. `middleware.ts` no longer exists.
Run: `test ! -f middleware.ts && grep -n "export async function proxy" proxy.ts`
Expected: one match.

- [ ] **Step 6: Automated checks**

Run: `npm test && npm run build && npm run lint; echo "lint exit: $?"`
Expected: tests pass; build succeeds (Turbopack is now the default; if it fails on something Turbopack-specific, switch the `build` script to `next build --webpack` and note why in the commit); lint runs without config/load errors (findings are fine). Compare the lint output with the baseline and list any *new* rule names (e.g. from `react-hooks` v7) in the commit body. Do not fix them.

- [ ] **Step 7: Manual smoke test**

Run: `npm run dev`, then in a browser:
1. Logged out, open `/dashboard` → redirected to `/login`; the tab icon loads.
2. Open `/login?message=test` → message is shown.
3. Log in → dashboard loads; reload → still logged in.
4. Start a timer, stop it → dashboard updates without a manual refresh.
5. Add a manual entry → it appears in `/history`; `/history?page=1` paginates.
6. Open `/stats` and `/settings`; change a setting and reload → it persists.
Expected: all six behave as on `main`. Any difference is a FAIL; fix before committing.

- [ ] **Step 8: Commit**

```bash
git add -A -- package.json package-lock.json eslint.config.mjs proxy.ts middleware.ts next-env.d.ts tsconfig.json src
git commit -m "chore: upgrade to Next.js 16 and React 19, ESLint flat config"
```
