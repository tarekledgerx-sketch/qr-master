# Deployment

QR Master deploys in two independent layers:

1. **Frontend (this repository, GitHub Actions):** web + admin static exports to GitHub Pages.
2. **Backend (optional, Supabase):** migrations, Auth settings, Edge Functions and secrets. Without it the site still builds and runs in clearly-labelled local mode.

The mobile app is not deployed by GitHub Actions; build it with Expo/EAS or run it locally through Expo Go.

## 1. GitHub Pages frontend

### URLs and layout

| App | Source workspace | Production URL | Base path |
| --- | --- | --- | --- |
| Web | `apps/web` | https://tarekledgerx-sketch.github.io/qr-master/ | `/qr-master` |
| Admin | `apps/admin` | https://tarekledgerx-sketch.github.io/qr-master/admin/ | `/qr-master/admin` |

Both are `output: 'export'` with `trailingSlash: true`, so every route is a folder with `index.html` (e.g. `/dashboard/codes/`). Dynamic data uses query strings, never dynamic route segments. `_next/` asset folders are prefixed with the base path and protected from Jekyll by `.nojekyll` (present in both `public/` folders and also created by the deploy workflow).

### Workflow: `.github/workflows/deploy.yml`

Triggers: `push` to `main`, or manual `workflow_dispatch`. Permissions: `contents: read`, `pages: write`, `id-token: write`; concurrency group `pages` with `cancel-in-progress: false`. Two jobs:

**`build`**
1. Checkout, pnpm 9.15.4, Node 20 with pnpm cache.
2. `pnpm install --frozen-lockfile`.
3. Build web (`pnpm --filter @qrmaster/web build`) with:
   - `NEXT_PUBLIC_BASE_PATH=/qr-master`
   - `NEXT_PUBLIC_SITE_URL=https://tarekledgerx-sketch.github.io/qr-master`
   - optional `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SHORT_LINK_BASE`, `NEXT_PUBLIC_PAYMENTS_ENABLED` from repository **Variables**.
4. Build admin (`pnpm --filter @qrmaster/admin build`) with `NEXT_PUBLIC_BASE_PATH=/qr-master`, `NEXT_PUBLIC_ADMIN_BASE_PATH=/qr-master/admin`, the same site URL, and the Supabase variables. The admin workflow does not receive `NEXT_PUBLIC_PAYMENTS_ENABLED`/short-link variables because it does not use them.
5. Merge exports: copy `apps/admin/out/.` into `apps/web/out/admin/` and ensure `apps/web/out/.nojekyll` exists.
6. `actions/configure-pages@v5` (`enablement: true`), then `actions/upload-pages-artifact@v3` with `path: apps/web/out`.

**`deploy`** (`needs: build`, environment `github-pages`): `actions/deploy-pages@v4` and exposes `steps.deployment.outputs.page_url`.

### One-time GitHub setup

1. Push the repository to GitHub with the default branch `main` (the workflow triggers only on `main`). If `develop` is pushed first, GitHub may make it the default branch: change **Settings → General → Default branch** to `main` (or `PATCH /repos/{owner}/{repo}` with `{"default_branch":"main"}` using an admin-authenticated token) so Pages/environment policies centre on `main`.
2. **Settings → Pages → Build and deployment → Source:** `GitHub Actions`. On a fresh repository where Pages has never been enabled, `actions/configure-pages@v5` with `enablement: true` can fail with **"Resource not accessible by integration"** (`Create Pages site failed`, `POST /repos/{owner}/{repo}/pages`) because the workflow's `GITHUB_TOKEN` is not permitted to create the Pages site. Enable Pages once through the settings UI, or with an admin-authenticated API call `POST /repos/{owner}/{repo}/pages` and body `{"build_type":"workflow"}`; then re-run the failed jobs. Once the Pages site exists, `configure-pages` succeeds and every later workflow run deploys normally.
3. **Settings → Actions → General → Workflow permissions:** allow read and write permissions (the workflow narrows this with its top-level `permissions` block). If your organization restricts `GITHUB_TOKEN` permissions, allow `pages: write` and `id-token: write` for this repository.
4. **Environment `github-pages` → deployment branches:** the environment must allow `main`. When Pages is first created while the repository's default branch is `develop`, GitHub may auto-create a custom branch policy that allows only `develop`; the Deploy job then fails with **"Branch `main` is not allowed to deploy to github-pages due to environment protection rules."** Under **Settings → Environments → github-pages → Deployment branches and tags**, allow `main` (and remove `develop` if only `main` should deploy). Via API: `POST /repos/{owner}/{repo}/environments/github-pages/deployment-branch-policies` with `{"name":"main","type":"branch"}`, then delete any `develop` policy. You may also add required reviewers for manual approval.
5. Optionally configure **Settings → Secrets and variables → Actions → Variables** for backend-enabled cloud mode (table below). Leave them unset for local mode.

Repository must be public for GitHub Pages on the free plan (or the account/organization must have Pages available for private repositories).

### Repository variables (all optional, all public)

Set these under **Settings → Secrets and variables → Actions → Variables** (not Secrets):

| Variable | Example | Effect when set |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://abcdefghijklmnop.supabase.co` | Switches web and admin to cloud mode |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGciOi...` (anon public key) | Required with the URL; RLS-protected public key |
| `NEXT_PUBLIC_SHORT_LINK_BASE` | `https://abcdefghijklmnop.supabase.co/functions/v1` | Short links become `<base>/r/<code>`; when unset, links use `<SITE_URL>/r/?c=<code>` and resolve through the static `/r` page calling the `r` function |
| `NEXT_PUBLIC_PAYMENTS_ENABLED` | `true` | Allows the billing UI to call `create-checkout`; the server still requires `platform_settings.payments_enabled` and Stripe secrets |

**Never put server secrets in repository Variables, Secrets passed to the build, or any `NEXT_PUBLIC_*` value.** They are inlined into the static JavaScript served publicly. `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `RATE_LIMIT_SALT` belong only in Supabase Edge Function secrets.

Variables are read at build time. After changing them, re-run **Deploy to GitHub Pages** (or push to `main`); a rebuild is required for the static bundle to pick them up.

### Manual deployment / local production preview

```bash
# Build exactly like CI (bash syntax; PowerShell: $env:NAME='value')
NEXT_PUBLIC_BASE_PATH=/qr-master NEXT_PUBLIC_SITE_URL=https://tarekledgerx-sketch.github.io/qr-master \
  pnpm --filter @qrmaster/web build
NEXT_PUBLIC_BASE_PATH=/qr-master NEXT_PUBLIC_ADMIN_BASE_PATH=/qr-master/admin \
  NEXT_PUBLIC_SITE_URL=https://tarekledgerx-sketch.github.io/qr-master \
  pnpm --filter @qrmaster/admin build
mkdir -p apps/web/out/admin && cp -R apps/admin/out/. apps/web/out/admin/
```

The output in `apps/web/out` is self-contained static files. To preview locally at `http://localhost:8080/qr-master/`, either build with the base path and serve `apps/web/out` mounted under `/qr-master` (for example `npx serve` with an appropriate rewrite/reverse proxy), or simply run `pnpm dev:web` for development. For a plain static server preview, build with `NEXT_PUBLIC_BASE_PATH=` (empty) and `NEXT_PUBLIC_ADMIN_BASE_PATH=/admin` so assets resolve from the server root. Direct `file://` opening does not work with client-side routing.

### Custom domain / user site

If hosting at the root of a custom domain or `*.github.io` user site:

- Set build env `NEXT_PUBLIC_BASE_PATH=` (empty or `/`) for web, and `NEXT_PUBLIC_ADMIN_BASE_PATH=/admin` for admin.
- Set `NEXT_PUBLIC_SITE_URL=https://your.domain` in the workflow.
- Add the custom domain in GitHub Pages and configure DNS per GitHub's instructions.
- Update `APP_URL` in Edge Function secrets and Auth redirect URLs to the same origin.
- Update the workflow's hard-coded base paths/site URL (they are currently written for the project-site URL).

## 2. Supabase backend deployment

Full steps and SQL are in [INSTALLATION.md](INSTALLATION.md). Summary:

```bash
supabase link --project-ref <ref>
supabase db push                       # applies supabase/migrations/*.sql
cp supabase/functions/.env.example supabase/functions/.env   # fill in; never commit
supabase secrets set --env-file supabase/functions/.env
supabase functions deploy              # uses supabase/config.toml for verify_jwt
```

- `supabase/config.toml` sets `verify_jwt = false` for `health`, `r`, `report-abuse`, `stripe-webhook` (own auth/signature handling) and `true` for `create-checkout`, `cancel-subscription`, `delete-account`.
- Required function secrets: `APP_URL`, `RATE_LIMIT_SALT`, and for payments `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are injected by the platform (needed explicitly only for local `supabase functions serve`).
- Auth → URL Configuration: Site URL = `${NEXT_PUBLIC_SITE_URL}`; Redirect URLs include `${NEXT_PUBLIC_SITE_URL}/**` (covers `/dashboard/` and `/reset-password/` redirects used by `auth.tsx`) and `http://localhost:3000/**` for local cloud-mode development. Add your custom domain similarly.
- Promote the first admin in the SQL editor:

  ```sql
  update public.profiles set role = 'super_admin' where email = 'you@example.com';
  ```

- Enable payments only after Stripe is ready:

  ```sql
  update public.platform_settings set payments_enabled = true where id = 1;
  ```

  Register the Stripe webhook at `https://<ref>.supabase.co/functions/v1/stripe-webhook` for `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, and set `STRIPE_WEBHOOK_SECRET` to that endpoint's signing secret. Plans activate only from verified webhook events.

- Health check after deployment: `curl https://<ref>.supabase.co/functions/v1/health` → `{"ok":true,"service":"qr-master-functions"}`.

### Environment matrix

| Place | Variables | Public? |
| --- | --- | --- |
| GitHub Actions build env / Repository Variables | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SHORT_LINK_BASE`, `NEXT_PUBLIC_PAYMENTS_ENABLED` (plus workflow-hard-coded base/site URLs) | Yes — inlined into static JS |
| `apps/web/.env.local` / `apps/admin/.env.local` | same public variables for local dev | Yes |
| Supabase Edge Function secrets | `APP_URL`, `RATE_LIMIT_SALT`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | No |
| Supabase platform-injected | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Service role is secret; never in frontend |
| Mobile (`EXPO_PUBLIC_WEB_URL`) | optional web app URL | Yes |

## 3. CI workflow (`.github/workflows/ci.yml`)

Runs on pushes to `main` and `develop`, pull requests, and manual dispatch. Single `verify` job (Node 20, pnpm 9.15.4, `pnpm install --frozen-lockfile`):

1. `pnpm typecheck` — all 8 workspaces.
2. `pnpm lint` — web, admin, mobile and packages.
3. `pnpm test` — core, validation, qr-engine, mobile (web/admin use `vitest --passWithNoTests`).
4. `pnpm --filter @qrmaster/web build` with Pages base path/site URL.
5. `pnpm --filter @qrmaster/admin build` with Pages base/admin paths.

Note: `NODE_OPTIONS=--max-old-space-size=3072` was used locally on one low-memory Windows run; the Ubuntu runners have sufficient memory with the default options. CI does not deploy; only `deploy.yml` does. If the job hits memory limits, add `NODE_OPTIONS: --max-old-space-size=4096` to job env.

CI does not run Deno/Supabase function tests, Playwright E2E, or mobile native builds. Edge Function pure helpers are covered by `@qrmaster/core` unit tests.

## 4. Mobile app distribution

- **Expo Go (SDK 53):** `pnpm dev:mobile` from the repo root, then scan the QR code with Expo Go (or press `a`/`i` with an emulator/simulator).
- **Standalone builds:** use EAS Build or `expo prebuild` in `apps/mobile` with your Expo/EAS account. No EAS project id or store credentials are committed. `EXPO_PUBLIC_WEB_URL` (optional env) changes the "open web app" link; default is the GitHub Pages URL.
- The mobile app is offline-only (no Supabase configuration, no account sync); it needs no backend deployment.

## 5. Release, rollback and verification

- **Release:** merge/push to `main` → `deploy.yml` builds and deploys → check the workflow run and the `github-pages` environment URL → open https://tarekledgerx-sketch.github.io/qr-master/ and `/admin/` and verify the generated page/asset URLs and mode badge.
- **Rollback:** redeploy a previous commit using **Actions → Deploy to GitHub Pages → Run workflow** on that commit (or revert the change on `main`). Do not force-push. Rollback of backend changes requires reverting/forward-fixing migrations (the migrations are not automatically reversible).
- **Post-deploy verification checklist:**
  - Web landing loads with assets under `/qr-master/_next/`; generator creates/exports a static QR; language toggle switches to RTL Arabic; theme toggle persists.
  - `/r/?c=<valid code>` in cloud mode resolves through the `r` function and requires a click before opening; error statuses render clearly.
  - Without Supabase variables the UI shows **Local mode** and does not claim cloud features.
  - Admin at `/admin/` shows "Backend configuration required" without env, or the sign-in gate with env; only active `admin`/`super_admin` profiles reach console pages.
  - Cloud dynamic QR redirects work at both the function URL and the `/r/?c=` fallback; scan analytics populate; payment controls show a disabled state unless all flags/secrets are configured.
- **Observed on the first real deployment:** run [50442315299](https://github.com/tarekledgerx-sketch/qr-master/actions/runs/50442315299) (attempt 3) of **Deploy to GitHub Pages** succeeded after Pages was enabled and the `github-pages` environment policy allowed `main`; **CI** succeeded on both `develop` and `main`. `https://tarekledgerx-sketch.github.io/qr-master/` and `https://tarekledgerx-sketch.github.io/qr-master/admin/` returned HTTP 200 with every referenced `_next` CSS/JS asset returning 200 (19 web assets, 13 admin assets); `/qr-master/dashboard/`, `/login/`, `/pricing/`, `/r/?c=AbCdEf12` and `/favicon.svg` also returned 200. This was verified with HTTP requests and the GitHub Actions API, not a browser click-through or E2E suite.
- **Not verified live:** applying the Supabase migrations and running the Deno Edge Functions against a Supabase project, Stripe Checkout/webhook delivery, and the mobile app on a physical device/emulator. Only the checks listed in [README.md](../README.md#verification-status) were actually run.
