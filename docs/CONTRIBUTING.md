# Contributing

Thanks for improving QR Master. This guide explains the workflow, conventions and checks expected for every change.

## 1. Setup

```bash
git clone https://github.com/tarekledgerx-sketch/qr-master.git
cd qr-master
pnpm install
pnpm dev:web     # http://localhost:3000 (local mode without Supabase env)
pnpm dev:admin   # http://localhost:3001/admin (shows unconfigured state without env)
pnpm dev:mobile  # Expo dev server for apps/mobile
```

Use Node.js ≥ 20.11 and pnpm 9.15.4 (the pinned `packageManager`). Do not mix npm/yarn installs; the workspace relies on pnpm's `workspace:*` links and Metro is configured for pnpm's layout.

To work against a real backend, copy `.env.example` into `apps/web/.env.local` / `apps/admin/.env.local` and fill in the public Supabase values as described in [INSTALLATION.md](INSTALLATION.md). Never commit filled env files.

## 2. Branching and commits

- `main` is production; every push triggers **Deploy to GitHub Pages** and **CI**.
- `develop` is the integration branch; pushes run **CI** (no deploy).
- Use focused branches from `develop`, e.g. `feat/dynamic-qr-schedule`, `fix/rtl-scanner-layout`, `docs/api-webhook`.
- Commit messages follow Conventional Commits style: `feat(web): ...`, `fix(core): ...`, `docs: ...`, `test(engine): ...`, `chore(ci): ...`. Keep commits scoped and buildable.
- Open a pull request into `develop` (or `main` for hotfixes). CI must pass. Never force-push shared branches. Do not commit generated outputs (`.next`, `out`, `dist`, `.expo`, coverage).
- Never commit secrets, tokens, service-role keys, Stripe keys, webhook secrets or filled `.env*` files.

## 3. Repository conventions

- **TypeScript strict mode** everywhere; `noUncheckedIndexedAccess` is enabled in the shared tsconfig and mobile. Avoid `any`; prefer explicit domain types from `@qrmaster/types`.
- **Imports:** apps use the `@/` alias for their `src`; shared code imports workspace packages by name (`@qrmaster/core`, etc.). Do not import across apps. In `packages/core`, Edge helpers copied for tests may use `.ts` import extensions (the package tsconfig enables `allowImportingTsExtensions`); app code must not.
- **Shared packages export TS source** and are transpiled by Next/Metro. Keep heavy browser-only modules behind separate subpath exports (`@qrmaster/qr-engine/pdf`, `.../raster`) so `jsPDF` stays out of initial bundles.
- **Pure logic belongs in packages.** If logic needs to be reused by web/mobile/Edge Functions or unit tested, put the pure part in `packages/core` (or the appropriate package) without React/DOM/Deno dependencies.
- **Styling:** Tailwind utility classes with the shared tokens; use logical properties/utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`) so Arabic RTL works. Components shared by web and admin belong in `@qrmaster/ui`; mobile uses React Native primitives from `apps/mobile/src/components/ui.tsx`.
- **i18n:** every user-facing string must use `t('key')` with entries in **both** `packages/core/src/i18n/en.ts` and `ar.ts`. Keep key parity (the dictionary is typed so missing keys fail typecheck). Do not hard-code English in components; validation/error keys returned from the database or functions must map to message keys. Arabic is genuine RTL (`dir="rtl"`), not just translated text.
- **No fake states:** never add controls that do nothing, simulated payments/upgrades, fabricated analytics, or "success" toasts when a backend call failed. Backend-dependent features must show an explicit local/disabled/unconfigured state. No unexplained `TODO`/placeholder handlers.
- **Static export constraints (web/admin):** no `useSearchParams` (use `useQueryParams`/`useQueryParam`), no dynamic route segments (`[id]`), no API routes/server actions/middleware, no `next/image` optimization. Read IDs from query strings. Remember `usePathname()` returns the path without `basePath`.
- **Accessibility and UX:** label form fields, keep keyboard focus styles, use `ConfirmDialog` for destructive actions, show loading skeletons/empty/error/success states, and support light/dark/system.
- **Formatting:** Prettier config is in `.prettierrc.json`; `pnpm format` / `pnpm format:check` cover `ts,tsx,md,json,css`.

## 4. Tests and quality gates

Run before opening a PR (and in CI):

```bash
pnpm typecheck
pnpm lint
pnpm test

# Pages-path static builds:
NEXT_PUBLIC_BASE_PATH=/qr-master NEXT_PUBLIC_SITE_URL=https://tarekledgerx-sketch.github.io/qr-master \
  pnpm --filter @qrmaster/web build
NEXT_PUBLIC_BASE_PATH=/qr-master NEXT_PUBLIC_ADMIN_BASE_PATH=/qr-master/admin \
  NEXT_PUBLIC_SITE_URL=https://tarekledgerx-sketch.github.io/qr-master \
  pnpm --filter @qrmaster/admin build
```

PowerShell equivalents use `$env:NAME='value'` before the command. If a low-memory Windows machine crashes Node during typecheck/tests/build, set `$env:NODE_OPTIONS='--max-old-space-size=3072'` for that command. On Linux/macOS set `NODE_OPTIONS=--max-old-space-size=3072`.

| Workspace | Test command | Current coverage |
| --- | --- | --- |
| `@qrmaster/core` | `pnpm --filter @qrmaster/core test` (watch: `test:watch`) | 72 tests: payload builders for 14 types, URL/redirect security and short codes, plans/quota/analytics/format, edge helper logic (Stripe signature/status/period, redirect evaluation/sanitization, UA classification, HTML escaping) |
| `@qrmaster/validation` | `pnpm --filter @qrmaster/validation test` | 13 tests for schemas |
| `@qrmaster/qr-engine` | `pnpm --filter @qrmaster/qr-engine test` | 17 tests for matrix/SVG rendering and design output |
| `@qrmaster/mobile` | `pnpm --filter @qrmaster/mobile test` | 8 tests: history core and scan classification/safe URL helpers |
| `@qrmaster/web`, `@qrmaster/admin` | `vitest run --passWithNoTests` | No component tests yet; verified by typecheck/lint/build |

Mobile vitest targets pure TS helpers only; it does not load React Native. To verify the Expo bundle without a device:

```bash
cd apps/mobile
CI=1 pnpm exec expo export --platform android --output-dir dist
```

Remove `apps/mobile/dist` afterwards (ignored by git). Document any check you could not run rather than claiming it passed.

### What is not covered yet

- No Deno runtime tests: Supabase Edge Functions import `_shared` modules that import `npm:@supabase/supabase-js`; the pure logic in `packages/core/src/__tests__/edge.test.ts` is the tested part. If you edit an Edge Function, keep logic in a dependency-free helper where practical and test it there.
- No Playwright/browser E2E suite, no live Supabase or Stripe integration tests, no mobile device tests in CI.

When adding tests, prefer Vitest in the nearest package and test edge cases (invalid input, boundary values, security rejection paths) rather than only happy paths.

## 5. Recipe: add or change a QR content type

The 14 content types are intentionally end-to-end. To add one, update all of:

1. `packages/types/src/index.ts` — `QR_CONTENT_TYPES`, input type, and any union members.
2. `packages/core/src/qr/payloads.ts` — `buildQrPayload` branch and escaping/description helpers.
3. `packages/validation/src/index.ts` — Zod schema and add to the discriminated union `qrContentSchema`.
4. `packages/core/src/i18n/en.ts` and `ar.ts` — `type.<name>`, `gen.content.<name>.*`, validation keys. Keep both files in sync.
5. Database: new migration altering the `qr_codes.type` check constraint (never edit an applied migration in production).
6. `apps/web/src/components/content-form.tsx` (and generator if type-specific behavior is needed) and `packages/ui` only if a new generic control is required.
7. `apps/mobile/src/lib/content-forms.ts` — field specs and `buildDraft` extras.
8. Tests: payload test, validation test, and update docs (`README.md`).

## 6. Recipe: database changes

- Create a new timestamped migration in `supabase/migrations/` (e.g. `20260102000000_add_feature.sql`). Do not edit migrations that have already been applied to shared environments; add a forward migration.
- Include RLS policies/grants for any new table or column that clients can access; default to deny. Add `updated_at` triggers where relevant.
- Keep `security definer` functions with an explicit `set search_path = public` (or `''` with fully qualified names) and revoke default execute privileges before granting to the intended role.
- If you add a table mutation that should be audited, attach `audit_row_change()` in the migration and extend its summary `if/elsif` chain.
- Update [DATABASE.md](DATABASE.md) (tables, RLS matrix, triggers) and, if externally visible, [API.md](API.md).
- Verify against a disposable local/staging Supabase project (`supabase db push` / `supabase db reset`). Migrations in this repo are safe on a fresh project; test any data backfill separately.

## 7. Recipe: Edge Functions and secrets

- Each function lives in `supabase/functions/<name>/index.ts`; shared helpers in `supabase/functions/_shared/`.
- Decide JWT behavior deliberately: public/webhook functions set `verify_jwt = false` in `supabase/config.toml` and **must** implement their own checks (signature verification, rate limiting, body validation). User-authenticated functions keep `verify_jwt = true` and still call `getAuthUser(req)` to resolve the user id.
- Use `serviceClient()` only inside functions; never expose the service-role key or return raw database/provider errors to callers. Log details server-side and return stable lowercase error codes.
- Validate and bound every input (size limits, enums, URL checks). Use `jsonResponse` / `htmlResponse` helpers for consistent headers; escape any value embedded in HTML (`escapeHtml`).
- New server secrets go in `supabase/functions/.env.example` as blank placeholders, are documented in `docs/INSTALLATION.md` / `docs/DEPLOYMENT.md`, and are set with `supabase secrets set`. Never put them in `NEXT_PUBLIC_*` or GitHub build variables.
- If logic can be pure (parsing, validation, signature check, status mapping), put it in `_shared` without Deno/Node-only imports and mirror/test it in `packages/core`.

## 8. Recipe: plans, quotas and billing

- Prices/limits live in `plan_configs` (seeded in the initial migration) and the UI metadata in `packages/core/src/plans.ts`. Keep `packages/types` `PlanLimits` in sync if adding a limit.
- Server enforcement belongs in the `enforce_folder_limits` / `enforce_qr_limits` triggers; update the migration and UI gating (`planAllows`) together.
- Paid plans must only activate through a verified `stripe-webhook` event. Never add a client-side "mark as paid" path or make `create-checkout` mutate subscriptions.
- The admin Plans page validates via `planUpdateSchema` and keeps yearly price at 10× monthly; payment enablement is server-managed (`platform_settings.payments_enabled`).

## 9. Documentation and security

- Update the relevant file in `docs/` and `README.md` when behavior, env vars, routes, schema or verification status changes. Be explicit about what was actually tested and what needs live credentials/devices.
- Treat everything in this repository as public. Review `git diff` and staged files before committing; `git status --ignored` should show `.env*` files only as ignored examples.
- Report security issues privately as described in [SECURITY.md](SECURITY.md#1-reporting-a-vulnerability).

## 10. Pull request checklist

- [ ] Change is scoped and follows existing patterns; no unrelated refactors mixed in.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test` pass locally.
- [ ] Web and admin static builds pass with the Pages base paths (if app code changed).
- [ ] New strings exist in both `en.ts` and `ar.ts`; RTL checked for layout changes.
- [ ] Backend-affecting changes include a migration/RLS update and docs; no secret values committed.
- [ ] New behavior is covered by unit tests where it is pure logic; untested runtime paths are called out in the PR description.
- [ ] No fake success/payment/analytics paths or unexplained TODOs introduced.
