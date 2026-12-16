# Measurement Plan — Vyact Consumer Web

**Status:** Active · **Owner:** Product + Eng
**GA4 property:** `G-E3XKWZP850`
**Runtime code:** [react/src/lib/analytics.ts](../react/src/lib/analytics.ts)
**Event catalog:** [docs/measurement/events.yaml](measurement/events.yaml)
**Last reviewed:** 2026-06-02

---

## Why this exists

GA4 is wired site-wide via `gtag.js` in
[react/index.html](../react/index.html) and auto-tracks pageviews. Until v7.1
no custom events fired (per `react/CHANGELOG.md` v6.3 note: "Custom event
tagging lands in v6.4" — still open). This plan defines the canonical event
catalog so engineering, GA4 Admin, and product/analytics review use a single
vocabulary.

## Privacy guardrails (non-negotiable)

1. **No PII** — never send name, email, household id, transaction
   description, raw amounts, account numbers, or member identifiers.
2. **Money is bucketed** via `bucketAmount()` before send.
3. **Categories** send only the catalog `id` (e.g. `food`), never the user's
   free-text note.
4. **User properties** are aggregate-only (household-size band, currency,
   theme, cloud-enabled flag) — no household id, no email hash.
5. **Local-only mode** still emits events (same web property), but
   cloud-derived properties are absent.
6. **Google Signals** stays OFF — see GA4 admin checklist §4.

## Event catalog

The authoritative event list is YAML at
[docs/measurement/events.yaml](measurement/events.yaml). This file describes
how to use it; the YAML is the source of truth for engineering review.

### Naming rules

- `snake_case`, present tense, ≤ 32 chars (GA4 limit is 40).
- Verb-noun: `txn_saved`, `filter_applied`, `report_period_changed`.
- A new event name requires a YAML entry **in the same PR** as the `track()`
  call. CI lint candidate `MSR-001` enforces this once landed.

## User properties (set once per session)

| Property | Type | Values | Source |
|---|---|---|---|
| `cloud_enabled` | bool | true/false | `!!VITE_SUPABASE_URL` |
| `base_currency` | string | ISO 4217 | `profile.baseCurrency` |
| `household_size` | int | 1, 2, 3, 4, 5+ | `members.length` (capped) |
| `theme` | enum | warm / dark / system | `profile.theme` |
| `app_version` | string | semver | `package.json` |

## North-star metrics by initiative

| Initiative | Primary metric (GA4 source) | Target |
|---|---|---|
| Track-specific modal (Item #1) | `txn_saved` median `duration_ms` per `track` | Spend < 12 s, Income < 10 s |
| Type-specific categories (Item #9) | % `txn_edited` events with `category` in `fields_changed` | drop ≥ 30 % |
| Calculator in amount (Item #6) | `calc_expression_used` ÷ `txn_saved` | ≥ 8 % of saves |
| Account linking (Item #5) | % `txn_saved` with `account_type` set | > 95 % @ 30 days |
| Findability (Item #4) | sessions with ≥ 1 `filter_applied` ÷ DAU | ≥ 35 % |
| Report interpretability (Item #8) | `report_drilldown_clicked` per Reports session | ≥ 1 |
| Onboarding (Item #7) | `onboarding_step_completed` funnel completion | ≥ 60 % |

## Activation funnel (GA4 Explorations)

```
session_start
  └─ first_visit
      └─ txn_modal_opened
          └─ txn_track_chosen
              └─ txn_saved          [step 5 = activated]
```

Drop-off > 35 % between any two steps is a release blocker.

## Marketing funnel (v10.49.0, marketing #5)

From visit to active household. Sources: the server-rendered public pages (`/`, `/learn`,
hubs, lessons — `react/api/_page.js` `vyTrack`) and the app (`lib/analytics.ts`). Every event
carries `platform` (web / pwa / android-app). GA loads ONLY on vyact.app / www.vyact.app
(`index.html` and `_page.js`), so localhost, CI, Vercel previews, stage/dev and the admin
app never count (#3/#4).

```
learn_card_view / landing visit
  └─ learn_cta_click / landing_cta_click   (carry ?ref= into sign-up)
      └─ sign_up            [key event]   (method, ref)
          └─ household_created
              └─ first_transaction_logged [key event]
                  ├─ member_invited       [key event]
                  ├─ budget_created
                  └─ whatsapp_linked / pwa_install
```

## Landing A/B test (v10.151.0, owner 12 Dec 2026)

`/` serves `landing.html` (A, today's page) or `landing-b.html` (B, "No more 'where did all the money go?'"), picked by
`react/middleware.js` with GrowthBook (feature `landing-thesis`, 50/50 on a random first-party id `vy_aid`). Crawlers
always get A. With no `GROWTHBOOK_CLIENT_KEY` everyone gets A (it ships dark); `?lv=a|b` forces a page for review.

| Event / parameter | Sent by | Notes |
|---|---|---|
| `experiment_viewed` {experiment_id, variation_id} | landing.html boot script, once per session | Only when the visitor is in the running experiment (`vy_exp` cookie) and GA is loaded (consent). GrowthBook reads it from GA4's BigQuery export |
| `landing_cta_click` + `variant` (a / b) | boot script and `Landing.tsx` | Goal metric: visitor → any landing CTA click |
| `sign_up` `ref` | sign-up links | B's links end in `_b` (`landing_hero_b`, `landing_footer_b`), so sign-ups split by page |

GrowthBook metrics (created in its UI from the GA4 data source): **goal** landing CTA click (proportion); **secondary**
sign-up, demo open (`landing_cta_click` placement = demo), first entry within 24 h, Learn click; **guardrail**
engaged-session rate. Register `variant` as an event-scoped custom dimension in GA4 (below).

**GrowthBook setup (16 Dec 2026).** Account and project "Vyact"; SDK client key in Vercel `GROWTHBOOK_CLIENT_KEY`
(Production; live since the 16 Dec deploy: visitors get `vy_aid` + `vy_lv`). Feature `landing-thesis` (string, default
`a`, Production) exists with **no rule yet**, so everyone gets A. GA4 → BigQuery daily export linked to Cloud project
`green-segment-465801-b7` (US); dataset `analytics_536874437` appears with the first export. Data source
"GA4 BigQuery (Vyact)" is the read-only **Custom** kind (not Event Forwarder), via service account
`growthbook-reader` (BigQuery Data Viewer + Job User only). Identifier type `id` = GA4 `user_pseudo_id`. The owner
approved the Cookies page row (`vy_aid`, `vy_lv`, `vy_exp`) on 16 Dec.

GrowthBook validates every query against BigQuery, so the next two need the dataset to exist:

Experiment assignment query (identifier `id`):

```sql
SELECT
  user_pseudo_id AS id,
  TIMESTAMP_MICROS(event_timestamp) AS timestamp,
  (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'experiment_id') AS experiment_id,
  (SELECT COALESCE(value.string_value, CAST(value.int_value AS STRING)) FROM UNNEST(event_params) WHERE key = 'variation_id') AS variation_id,
  device.category AS device,
  geo.country AS country
FROM `green-segment-465801-b7.analytics_536874437.events_*`
WHERE event_name = 'experiment_viewed'
  AND _TABLE_SUFFIX BETWEEN '{{date startDateISO "yyyyMMdd"}}' AND '{{date endDateISO "yyyyMMdd"}}'
```

Fact table "GA4 events" (identifier `id`), with the metrics below as filters on it:

```sql
SELECT
  user_pseudo_id AS id,
  TIMESTAMP_MICROS(event_timestamp) AS timestamp,
  event_name,
  (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'placement') AS placement,
  (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'ref') AS ref,
  (SELECT COALESCE(value.string_value, CAST(value.int_value AS STRING)) FROM UNNEST(event_params) WHERE key = 'session_engaged') AS session_engaged
FROM `green-segment-465801-b7.analytics_536874437.events_*`
WHERE _TABLE_SUFFIX BETWEEN '{{date startDateISO "yyyyMMdd"}}' AND '{{date endDateISO "yyyyMMdd"}}'
```

| Metric (proportion) | Filter | Role |
|---|---|---|
| Landing CTA click | `event_name = 'landing_cta_click'` | goal |
| Demo open | `event_name = 'landing_cta_click' AND placement LIKE 'demo%'` | secondary |
| Sign-up | `event_name = 'sign_up'` | secondary |
| First entry | `event_name = 'first_transaction_logged'` (window 24 h) | secondary |
| Learn click | `event_name = 'learn_cta_click'` | secondary |
| Engaged session | `session_engaged = '1'` | guardrail (must not drop) |

Then: experiment rule on `landing-thesis` (tracking key `landing-thesis`, variations `a` / `b`, 50/50, hashed on `id`
= `vy_aid`), check `?lv=b` and a stable variant per `vy_aid`, and start only on the owner's go-ahead.

## GA4 admin checklist (one-time, owned by Product Analytics)

Each item below corresponds to clicks in **GA4 → Admin** for property
`G-E3XKWZP850`. Tick the box and PR a snapshot of the Admin screen as
proof when complete.

### 1. Mark events as conversions
**Admin → Events → Mark as conversion**
- [ ] `txn_saved`
- [ ] `onboarding_step_completed` (filter `step = 'final'`)
- [ ] `saved_view_created`

### 2. Register custom dimensions
**Admin → Custom definitions → Custom dimensions → Create**

| Dimension name | Scope | Event parameter |
|---|---|---|
| Track | Event | `track` |
| Amount bucket | Event | `amount_bucket` |
| Category id | Event | `category_id` |
| Surface | Event | `surface` |
| Reason | Event | `reason` |
| Insight kind | Event | `insight_kind` |
| Feature flag | Event | `flag` |
| Variant | Event | `variant` |
| Cloud enabled | User | `cloud_enabled` |
| Base currency | User | `base_currency` |
| Household size | User | `household_size` |
| Theme | User | `theme` |
| App version | User | `app_version` |

### 3. Register custom metric
| Metric name | Scope | Unit | Parameter |
|---|---|---|---|
| Modal duration (ms) | Event | Milliseconds | `duration_ms` |

### 4. Data-stream config
- [ ] **Enhanced measurement** — keep ON (pageviews, scrolls, outbound).
- [ ] **Cross-domain** — add `vyact-twentyx.vercel.app` and
      `vyact-admin.vercel.app` to the allowed domains list.
- [ ] **Google Signals** — leave OFF (privacy guardrail).
- [ ] **IP anonymization** — already default in GA4; confirm visible.

### 5. Audiences
**Admin → Audiences → New audience**
- [ ] *Activated* — `txn_saved` ≥ 1
- [ ] *Power users* — `txn_saved` ≥ 10 in last 7 days
- [ ] *At-risk* — `session_start` ≥ 1 in last 14 days, no `txn_saved`
- [ ] *Multi-currency* — `txn_saved` with ≥ 2 distinct `currency`

### 6. Pinned reports
**Library → Library → Create collection "Vyact Activation"**
- [ ] Activation funnel (Exploration, 5 steps above)
- [ ] Track distribution — bar of `txn_saved` by `track`
- [ ] Modal duration — distribution of `duration_ms` by `track` (p50/p90)
- [ ] Filter usage — `filter_applied` per session by `page`
- [ ] Insight engagement — `insight_actioned` ÷ (`insight_actioned` +
      `insight_dismissed`)

### 7. DebugView validation (every release shipping new events)
1. Append `?debug_mode=1` to the staging URL.
2. Open **GA4 → Admin → DebugView**.
3. Run the relevant flow; assert each event from `events.yaml` appears
   with the expected parameter set.
4. Attach the DebugView screenshot to the release PR.

### 8. Retention
- [ ] **Admin → Data settings → Data retention** — set to **14 months**
      (max for free tier).
- [ ] Confirm **Reset on new activity** is ON.

## Engineering review gates

A PR that adds, removes, or changes a `track()` call MUST:

1. Update [docs/measurement/events.yaml](measurement/events.yaml) in the
   same commit.
2. Cite the event name(s) in the PR description.
3. Pass DebugView validation (screenshot attached) for any new event.

## Test inventory deltas

New rows for `react/e2e/TEST_CASE_INVENTORY.md`:

- **CON-E2E-012** — `gtag` snippet present and `dataLayer` initialised
  on every primary route (S-tier, ~3 h).
- **CON-E2E-013** — `feature_flag_exposure` fires exactly once per session
  for `vt_feature_track_picker` (M-tier, ~6 h).
- **§28 NEW · Telemetry (TLM-FC)** — proposed new section once event
  coverage exceeds 5 callsites:
  - **TLM-FC-001** — `txn_saved` payload contains all required params,
    no PII fields present (M-tier, ~6 h).
  - **TLM-FC-002** — Analytics is no-op when `__vt_store` is present
    (S-tier, ~3 h).
  - **TLM-FC-003** — `bucketAmount()` boundaries (unit test, S-tier).

## Owners

| Area | Owner |
|---|---|
| Event catalog (YAML + this file) | Product |
| `analytics.ts` runtime | Eng — Frontend |
| GA4 admin (dimensions / metrics / conversions / audiences) | Product Analytics |
| DebugView sign-off per release | Release manager |
