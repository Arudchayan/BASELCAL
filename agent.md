# BaselCal — maintainer notes

Last verified: 2026-09-08

Public outline and cohort requirements checked: 2026-12-12.

BaselCal is a React + Vite + TypeScript app for planning and **validating** University of Basel MSc curricula against official credit rules. **Phase 1** adds a multi-degree pack foundation; only **Data Science** is fully enabled. The header switcher lists Computer Science and Mathematics as **Coming soon**.

## Degree packs (Phase 1)

- Packs live in `degrees/<programmeId>/` (`manifest.json`, `rules.json`).
- `src/degrees/registry.ts` — programme list, enabled flags, `getPackRules()`.
- Plans keyed per programme: `basel-plan-v7:<id>`; active programme in `basel-active-programme-v1`.
- CS/Math manifests exist with `enabled: false`; enabling them is Phase 2/3 work.

## Degree rules (`degrees/data-science/rules.json` → `src/degreeRules.ts`)

Pack rules are canonical. `degree_rules.json` mirrors DS **targets** for `validate_all.cjs` only — keep in sync when targets change (`npm run validate` CHECK 4).

| Bucket | Rule |
|--------|------|
| Admission (Auflagen) | Student-specific integer **[0, 30]**, default **0**. Above 30 is excluded (not a valid plan state). Set in the UI or `config/student.local.json` |
| Mathematical Foundations | **Min 18 CP** |
| Machine Learning Foundations | **Min 18 CP** |
| Systems Foundations | **Min 18 CP** |
| Foundations combined | **Min 64 CP** |
| Electives in Data Science | **Exactly 20 CP** |
| Thesis block | **Exactly 36 CP** (Prep 6 + Thesis 30) |
| Master's total | **Exactly 120 CP** |
| Grand total | **120 + Auflagen only** |

Exact buckets **fail on overshoot**. Run `npm run validate` after catalog or example-plan changes.

Admission courses in the catalog (Analysis, Algorithms & Data Structures, Scientific Computing) are a typical Auflagen set, not a universal requirement. Each student must match their Zulassungsbescheid.

## Public example outline

`src/examplePlan.json` is a **sample** four-semester outline used by **Load example outline**. It is not a personal enrollment and not an official recommendation.

Master’s-only mix (no AD-* Auflagen courses) with schedulability gates (`npm run validate` CHECK 6):

- Public sample is **not** a personal enrollment. Admission target is **0**.
- The August 2026 cohort outline includes Mathematics of Data Science (`M-66096`), Machine Learning (`ML-17165`), and Foundations of Distributed Systems (`S-45402`). Thesis preparation precedes thesis work; 80 CP are planned before S4, not presumed earned.
- Planned credits and published slots are not enrolment or thesis eligibility. Fall 2027, Spring 2028, and learning contracts must still be confirmed.
- The example does not rely on HPC (17164) or Distributed Information Systems (15729): the 2027 VV lists 6 CP each, while the August 2026 programme guide lists 4. Confirm degree credit before using either in an actual plan.

## Domain rules

- **Jahreskurs:** `AD-10489-1` carries the annual course's full 8 CP in Fall; `AD-10489-2` is the Spring continuation with 0 additional CP.
- **Offerings:** `src/offering.ts` parses lowercase `when` strings (fall/spring/biennial/irregular/contract).
- **Learning contracts:** ML, Systems, and Data Science projects each have mutually exclusive 6/12 CP variants.
- **Cross-listings:** planned courses persist one `allocatedModule`; CP is counted only in that chosen eligible module.
- **Persistence:** plan stored as IDs or `{ id, allocatedModule }` per programme (`basel-plan-v7:<id>`). Empty storage stays empty unless a private student config sets `seedPlan`.
- **Private overlay:** Local: `config/student.local.json` (Vite `define`, never on Vercel/CI). Hosted: server env `STUDENT_CONFIG` returned only by `/api/unlock` after `PLANNER_USER`/`PLANNER_PASSWORD`. Unlock overlay lives in `sessionStorage`. Tests set `BASELCAL_DISABLE_STUDENT_CONFIG=1`.

## Data pipeline

```
vv_scrape_cache.json  →  scrape_and_apply_vv.cjs  →  src/courses.ts
                                                       ↓
                                               npm run validate
```

See [DATA.md](DATA.md). Fall 2026 module tree is reconciled; Spring 2027 is not published until 2026-11-30.

## Commands

- `npm run dev` — local UI
- `npm run build` — typecheck + production build
- `npm run validate` — catalog + official 120 CP rules + example outline + time/room snapshot
- `npm run validate:details:live` — scrape live VV for title/CP/times/rooms
- `npm run audit:modules` / `npm run refresh:modules`
- `npm test` — Playwright suite (generic config)

## Agent handoff

1. Do **not** change official 120 CP math without `npm run validate` passing.
2. Keep personal plans and home coordinates out of git.
3. Keep UI premium (glass + motion) but never sacrifice validation honesty.
