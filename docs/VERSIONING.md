# Versioning

How a Vyact release gets its number (owner decision, 23 Nov 2026). Binding for the consumer app (`react/`) and the
admin console (`admin/`); summarised in CLAUDE.md › Versioning.

## Why this exists

The numbers had stopped meaning anything:

- **308 version headings in about 6.5 months** since the React port (10 May 2026).
- **v6 → v10 in nine weeks**, then **198 releases inside v10** in 4.5 months: 145 minor and only 53 patch.
- Minor had become "one PR". Fixes ("Your name shows as your name", 10.113.0), internal work ("The tools that build
  and ship Vyact are pinned", 10.137.0) and every step of a multi-PR program (the W1a–W8d audit fixes, about 25
  minors; Track E steps 1–6; Aurora 4.0 A1–A8) each took a minor. Up to 11 versions were released in one day.
- Majors went the other way: v8 (onboarding) and v9 (transaction forms) were rebuilds, not changes customers had to
  relearn.
- Git tags stopped at v9.5.6.

Under the rules below, the same v10 work would be about v10.35–40.

## The rule: MAJOR.MINOR.PATCH, PATCH by default

Every production release still gets a version: the update banner, error reports and support tickets depend on it.
Choose the bump by asking, in order:

| Ask | If yes | Covers |
|---|---|---|
| 1. Is it a **milestone**, or does it make customers **relearn** the app or **act** on their data? | **MAJOR** | Public launch; a full redesign that moves navigation; a rebrand; a change to how money is counted that alters past totals; a data migration needing user action; plans or pricing; dropping a platform or a feature people use |
| 2. Can a customer **do something new**, or does something they use **work differently** in a way they would notice? | **MINOR** | A new capability, screen or flow; a new Pip skill; a change to figures customers see; removing a feature before launch |
| 3. Anything else | **PATCH** | Fixes, wording, speed, security hardening, staff and internal tools, tests, CI, docs, dependencies, infrastructure, migrations customers don't see |

### Tie-breakers

- **One program, one minor.** A multi-PR program takes a minor with its first customer-visible step; its later
  steps are patches of it (Track E would have been 10.96.0, then 10.96.1 … 10.96.5).
- **Changed figures are a MINOR.** A fix that changes numbers customers have already seen is a minor, because they
  will notice.
- **Security fixes are a PATCH**, however large. Staff-only features are a PATCH.
- **At most one minor a day.** Two features finished the same day share a minor.
- **A PR that only touches docs or CI** does not need a release at all. If it ships with the app, it is a PATCH.

### Examples from our history

| Version | What | Under these rules |
|---|---|---|
| v7.0.0 | Rebrand FinFlow → Vyact | MAJOR ✅ |
| v10.0.0 | Aurora redesign | MAJOR ✅ |
| v8.0.0 / v9.0.0 | Onboarding module / transaction forms rebuilt | MINOR |
| 10.107.0 | Pip, the household's planner | MINOR ✅ |
| 10.141.0 | Pip makes changes you approve | MINOR ✅ |
| 10.66.0 | One currency per household, nothing converted | MINOR ✅ (figures change) |
| 10.113.0 | Your name shows as your name | PATCH |
| 10.123.0 / 10.137.0 | Scheduled jobs call their project / build tools pinned | PATCH |
| 10.106.1 | Pip can run on Amazon Nova Lite | PATCH ✅ |
| 10.144.1 | Pip eval (a staff tool) | PATCH ✅ (first release under these rules) |

## Changelog layout (from v10.144 on)

One `##` heading per minor line, and each release under it as a `###`, newest first:

```
## v10.144 — Pip corrects or deletes an entry you already recorded
### v10.144.1 — Pip eval: a question bank and three checks *(2026-11-23)*
### v10.144.0 — Pip corrects or deletes an entry you already recorded *(2026-11-23)*
```

The banner line "Current production version" names the exact release (`v10.144.1`); `version-drift-check.mjs`
keeps it equal to `package.json`, README and VERSIONS. Older entries keep their original layout.

## Tags

Every MINOR and MAJOR release is tagged on `main` (`v10.144.0`) when it merges. Patches may be tagged. v10's
already-released minors were tagged back to the commit that shipped each one (23 Nov 2026).

## Where the product is, and what comes next

Vyact is **pre-launch**: live at vyact.app, but no real customers onboarded yet, and Android is in internal
testing. The next major is the **launch**, so it means something to customers. v10 continues until then.

| Version | Meaning |
|---|---|
| 10.144.x | Pip corrects and deletes entries (10.144.0); Pip eval (10.144.1) |
| 10.145.0 … | Further capabilities before launch (Pip: debt payments, settling a split, schedule changes; bank statement import; "what if" forecasts), each a minor, with fixes as patches |
| **11.0.0** | **Public launch.** Criteria: first real households onboarded; Android on Play production; privacy and support ready; Pip eval bars met |
| 11.x | About one minor a month for features; patches in between |
| 12.0.0 | The next change customers must relearn: a redesign, a different money model, or plans and pricing |

## Other version lines

- **Admin console:** its own `1.x` line, same rules.
- **Android:** `0.x` until launch, with the web version it ships recorded in VERSIONS.md (0.5 = 10.107.1). From
  launch, `versionName` matches the web version it ships (11.0.0), and `versionCode` keeps counting up.
- **Database:** named by migration, not numbered.
