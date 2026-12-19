# QR Master

A production-oriented QR code platform: generate scannable static QR codes, manage editable dynamic QR codes with scan analytics, scan safely in the browser, and operate the service from a role-gated admin console. The UI is fully bilingual (**English** and **Arabic with RTL**) and supports light, dark and system themes.

- **Web app (static export):** https://tarekledgerx-sketch.github.io/qr-master/
- **Admin console (static export under the same site):** https://tarekledgerx-sketch.github.io/qr-master/admin/

The repository is a pnpm + Turborepo TypeScript monorepo containing the web app, admin console, Expo mobile companion, shared packages and Supabase backend (schema, RLS, Edge Functions).

---

## What is implemented

### QR engine and generator (`apps/web`, `packages/qr-engine`, `packages/core`)

- **14 content types:** URL, plain text, Wi-Fi, vCard contact, phone, email, SMS, WhatsApp, location, social profile (Instagram, X, Facebook, LinkedIn, TikTok, YouTube, GitHub, Snapchat, Telegram), calendar event (iCalendar), file link, product and payment link — all built by `buildQrPayload` with proper escaping for Wi-Fi/vCard/iCalendar.
- **Customization:** foreground/background colors, gradient foreground, dot/corner/eye styles, center logo (plan-gated, raster PNG/JPEG/WebP data URL only, max 1 MB), frames (simple, rounded, bottom label, top label, badge), labels, CTA text, size (incl. print presets), quiet zone and error-correction level.
- **Templates & live preview** with a custom SVG matrix renderer (`qrcode` matrix + our own SVG painting).
- **Scannability review:** contrast ratio and design evaluation (`evaluateDesign`) surface specific warnings (low contrast, inverted colours, small quiet zone, oversized logo, etc.) in both web and mobile.
- **Export:** PNG (SVG rendered to canvas), SVG, and PDF (`jsPDF`, lazy-loaded, Pro/Business plan gated on the web app).

### Scanner (`apps/web/scanner`, `apps/mobile` scan tab)

- Camera scanning with camera switching and flashlight where the browser/device supports `MediaStreamTrack` torch (camera loop decodes frames with `jsQR`; `expo-camera` on mobile), plus image upload scanning on the web.
- Local scan history, copy and share.
- **Safe link preview:** every scanned destination is re-validated before opening; opening external links always requires explicit confirmation and is never automatic. Non-http(s) schemes and private/blocked hosts are rejected.

### Accounts, dynamic QR codes and analytics (`apps/web`, Supabase)

- Cloud mode: email/password register, login, email verification, forgot/reset password and logout via Supabase Auth; profile settings and password change; account deletion through an authenticated Edge Function. In local mode, local accounts support register/login/logout, profile settings, password change and deletion, while email verification and password-reset emails require the cloud backend and say so.
- Two data adapters in the web app:
  - **Local mode** (default when Supabase env vars are absent): data is stored in the browser (`localStorage`) with locally hashed credentials. It is clearly labelled as local mode, limited to the Free plan, and **does not pretend** to support dynamic QR codes, cloud analytics or payments.
  - **Cloud mode** (Supabase URL + anon key configured): Supabase Auth and PostgreSQL with Row Level Security for all user data.
- **Dynamic QR codes:** secure random short codes, editable destination, pause/enable/disable, scheduling (`starts_at`/`expires_at`), expiry, open-redirect protection, rate-limited short-link resolver Edge Function (`r`), scan tracking, and abuse reporting.
- **Analytics:** scans over time with date ranges and granularity, device/browser/OS breakdown, approximate country (from CDN/edge headers when present), referrer host, top codes, and CSV export. Metrics are privacy-first: no visitor fingerprinting and no fake "unique visitors" claims.
- **Dashboard:** overview, QR list with search/filter/sort/pagination, bulk actions (archive, delete, etc.), rename, duplicate, favorite, folders, analytics, scanner, settings and billing.

### Admin console (`apps/admin`)

Separate static Next.js export mounted at `/admin`. It trusts nothing from the client: every read/write uses the Supabase anon key plus RLS, and admin access is re-read from `public.profiles.role` / `status` on each session sync. No service-role key is present in the browser.

- **Overview:** real platform metrics (users, active users, QR codes, dynamic codes, 30-day scans, MRR from paid plans, conversion), recent abuse reports and recent audit entries.
- **Users:** search (email, name or id), status and effective-plan filters, suspend (with mandatory reason) / reactivate. Role is displayed as a badge; role changes are SQL-only.
- **QR moderation:** search, filter by status/mode, disable (with reason) / re-enable.
- **Subscriptions & payments:** read-only views of subscriptions and payment records.
- **Plans:** edit monthly price and static/dynamic limits per plan (`planUpdateSchema`); yearly price is kept at 10× monthly. Feature flags remain schema-managed.
- **Abuse reports:** filter/search, resolve/dismiss, disable the reported code with a reason.
- **Audit log:** filterable table joined with actor e-mails.
- **Platform settings:** maintenance mode, signups enabled, redirect rate limit; payments-enabled state is shown read-only because it is server-environment configuration.

### Mobile companion (`apps/mobile`)

Expo SDK 53 + expo-router app with four tabs:

- **Generate:** all 14 content types, design templates, live SVG preview rendered with `react-native-svg`, scannability warning, copy/share and save to device history.
- **Scan:** camera QR scanning (with permission handling, torch and camera switch), safe-link confirmation before opening, copy, save to history.
- **History:** local history (AsyncStorage), filter by generated/scanned, copy, open safely, delete or clear.
- **Settings:** English/Arabic with RTL-aware fields, light/dark/system theme, history management, link to the web app.

The mobile app is **offline-first**: history lives on the device only. Dynamic QR management, analytics and billing require the web app with Supabase. The Android JS bundle was verified with `expo export`; the app has not been run on a physical device or emulator in this environment (see *Verification status*).

---

## Repository layout

```
apps/
  web/      Next.js 15 static export — public site, generator, scanner, auth, dashboard
  admin/    Next.js 15 static export — admin console (served at /admin)
  mobile/   Expo SDK 53 app (expo-router)
packages/
  core/        payload builders, QR design + evaluation, URL safety, short codes,
               plans, analytics aggregation, formatting, en/ar dictionaries
  qr-engine/   QR matrix, SVG renderer, raster helpers, lazy PDF export
  validation/  Zod schemas shared by web, admin and functions
  types/       Shared TypeScript domain types
  ui/          Radix-based shadcn-style component library used by web + admin
supabase/
  migrations/  PostgreSQL schema, triggers, RLS and RPCs
  functions/   Edge Functions (Deno): r, report-abuse, create-checkout,
               cancel-subscription, delete-account, stripe-webhook, health
  config.toml
docs/          INSTALLATION, ARCHITECTURE, DATABASE, API, DEPLOYMENT, SECURITY, CONTRIBUTING
.github/workflows/  ci.yml (typecheck/lint/test/build), deploy.yml (GitHub Pages)
```

## Quick start

Requirements: Node.js ≥ 20.11, pnpm 9 (`corepack enable` or `npm i -g pnpm@9.15.4`).

```bash
pnpm install
pnpm dev:web       # http://localhost:3000  (local mode without env vars)
pnpm dev:admin     # http://localhost:3001/admin
pnpm dev:mobile    # Expo dev server (see docs/INSTALLATION.md)
```

Quality gates:

```bash
pnpm typecheck
pnpm lint
pnpm test
# Static builds with the GitHub Pages base path:
NEXT_PUBLIC_BASE_PATH=/qr-master pnpm --filter @qrmaster/web build
NEXT_PUBLIC_BASE_PATH=/qr-master NEXT_PUBLIC_ADMIN_BASE_PATH=/qr-master/admin pnpm --filter @qrmaster/admin build
```

Configuration is read from `NEXT_PUBLIC_*` environment variables at build time (see `.env.example`). Nothing secret belongs in the web or admin apps. Server secrets live only in Supabase Edge Function secrets.

## Verification status

Verified in this environment:

| Check | Result |
| --- | --- |
| `pnpm typecheck` (all 8 workspaces) | passed |
| `pnpm lint` (web, admin, mobile, packages) | passed (one existing Next.js custom-font advisory warning in `apps/web`) |
| Unit tests — `@qrmaster/core` | 72 passed (payloads, URL/security, plans/analytics/format/i18n, edge-function pure logic) |
| Unit tests — `@qrmaster/validation` | 13 passed |
| Unit tests — `@qrmaster/qr-engine` | 17 passed |
| Unit tests — `@qrmaster/mobile` | 8 passed (history core, scan classification/safe URL) |
| Web static export (`basePath=/qr-master`) | passed — 24 routes exported |
| Admin static export (`basePath=/qr-master/admin`) | passed — 10 routes exported |
| Mobile Android bundle (`expo export --platform android`) | passed — Metro bundle built |
| `GET /health` contract, edge helpers | pure-logic unit tests only |
| GitHub Actions CI — `develop` and `main` | passed (run `50442000280` / `50442315180`) |
| GitHub Actions Deploy to GitHub Pages — `main` | passed after one-time Pages setup (run `50442315299`, attempt 3) |
| Live static site via HTTP | `https://tarekledgerx-sketch.github.io/qr-master/` and `/admin/` returned 200; all referenced `_next` assets and sampled routes returned 200 (HTTP checks + workflow logs, no browser E2E) |

**Not verified here** (requires accounts/credentials or devices the agent does not have):

- Applying migrations to a live Supabase project and running the Deno Edge Functions in Supabase (they are unit-tested only where logic is pure; see `docs/API.md`).
- Live Stripe Checkout / webhook delivery. Paid plans activate **only** when `stripe-webhook` verifies a provider signature with `STRIPE_WEBHOOK_SECRET`; with payments disabled or unconfigured the UI says so and never fabricates a successful payment.
- Camera scanning / AsyncStorage on a physical mobile device or emulator (only the Metro/Android JS bundle export was run).
- Browser E2E automation against the deployed site (no E2E suite is included yet; live checks above are HTTP-level only).

## Documentation

- [docs/INSTALLATION.md](docs/INSTALLATION.md) — local setup, environment variables, Supabase bootstrap, mobile setup
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — applications, packages, data flow, local vs cloud mode
- [docs/DATABASE.md](docs/DATABASE.md) — tables, triggers, RLS policies, helper functions, quotas, audit log
- [docs/API.md](docs/API.md) — Edge Function endpoints, auth, payloads, webhook events
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — GitHub Pages workflow, optional backend variables, Supabase deployment
- [docs/SECURITY.md](docs/SECURITY.md) — threat model, controls, secrets handling, abuse handling
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) — workflow, coding standards, testing, migrations

## Honest limitations

- GitHub Pages is static hosting. Without optional Supabase repository variables the deployed site runs in **local mode**: generator, scanner, templates, exports (Free plan) and local dashboard work per-browser; accounts, dynamic short links, analytics, cloud sync and payments need Supabase.
- Billing is architected around Stripe Checkout + webhooks, but no payment provider account is configured in this repository. Payments are off by default.
- The mobile app is a local-only companion; it has no account sync.
