# Dependency advisory triage

Closes audit 2026-10-04 **GATE-05** (and the TD-38 register item) for runtime dependencies. CI
(`.github/workflows/ci.yml`, "Runtime dependency audit") runs
`npm audit --omit=dev --audit-level=high` for `react/` and `admin/`. Any **high or critical**
advisory in a runtime dependency fails the build. Moderate and lower are triaged here.

## Resolved: React Router (7 Dec 2026, v10.145.1)

React Router 6.30.6 carried GHSA-wrjc-x8rr-h8h6 (open redirect via a backslash in `<Link>` / `useNavigate`),
GHSA-337j-9hxr-rhxg (SSR `deserializeErrors()`), GHSA-7m2v-44vx-v55w (tab character in `redirect()` paths) and
GHSA-x8j4-g9rr-8j87 (ReDoS in `matchPath`). In December the range was widened to 6.0.0 – 7.18.2 and one was rated
**high**, so the CI audit failed with no 6.x fix available. Both apps now run **React Router 7.18.7**, which fixes
all four. The post-sign-in `next` parameter is still checked by `react/src/lib/postAuth.ts` `safeNext` (backslashes
and control characters rejected, result must stay on our origin), as defence in depth.

React Router 7 imports `react-dom`, so `react/vite.config.ts` gives React its own eager chunk; without it the
`vendor-core` group was folded into the app entry and the entry went over its 350 KB budget (GATE-06).

No moderate runtime advisories are open.

## Dev-only advisories

These are in build and test tooling (Vite plugins, Playwright, Puppeteer, Lighthouse) and never reach a user's browser. Review them when the tools are next upgraded. They are not gated.

## How to re-run

```bash
cd react && npm audit --omit=dev
```

```bash
cd admin && npm audit --omit=dev
```

When a new moderate advisory appears, add a row above with its status (mitigated, not applicable,
or a planned fix). A high or critical one fails CI until it is fixed or explicitly overridden.
