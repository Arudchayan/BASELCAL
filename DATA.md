# BaselCal data files

Canonical runtime catalog: **`src/courses.ts`**.

## Syllabus and prerequisite evidence

The syllabus cleanup in #251 uses the University of Basel [course directory](https://vorlesungsverzeichnis.unibas.ch/en/course-directory) snapshot in `vv_catalog_details.json` (2026-12-21). Look up the numeric `id` from each course URL in `details`. Highlights summarize selected topics from the description, sometimes in translation. For ML-45366, E-53822, E-58920 and E-64323, the matching descriptions come from earlier listings 297695, 299034, 298058 and 303302 respectively. Those topics also appear in the current catalog descriptions.

When a practical refers back to a lecture or the listing gives no topics, omit unsupported highlights. An absent prerequisite means the directory did not specify one. The snapshot has null prerequisites for AD-62060, M-19300, M-79161, E-11680 and E-25637. Recheck these records when refreshing the snapshot and update `src/catalogContent.test.ts` if requirements change.

The six-credit project records follow their twelve-credit counterparts. The learning contract determines the project scope, supervision and assessment. Keep unsupported prerequisite text out of `vv_scrape_cache.json` as well, since the scraper reuses cached entries.

## Degree packs (Phase 1)

Each MSc programme is a **degree pack** under `degrees/<id>/`:

| Path | Role |
|------|------|
| `degrees/data-science/manifest.json` | Display name, enabled flag, total CP, source labels |
| `degrees/data-science/rules.json` | **Source of truth** for DS CP targets and UI bucket labels |
| `degrees/computer-science/`, `degrees/mathematics/` | Registered stubs (`enabled: false`) until Phase 2/3 |

Runtime: `src/degrees/registry.ts` loads manifests; `src/degrees/dataSciencePack.ts` imports pack rules; `src/degreeRules.ts` re-exports DS evaluation for the app.

**`degree_rules.json`** (repo root) mirrors `degrees/data-science/rules.json` **targets only** so `validate_all.cjs` can run without the TS bundler. After editing pack rules, keep targets in sync — `npm run validate` checks parity.

## Data Science thesis milestones

The [University of Basel study plan effective in Fall 2026, pages 2–3](https://www.unibas.ch/dam/jcr:d8b53050-7f04-468f-93f5-d432b53617a0/MSG_Data%20Science_01.2026-12-04-08-41-16.pdf) governs the synthetic `T-PREP` and `T-THESIS` records and `src/thesisReadiness.ts`.

- Before preparation, obtain approval for the study contract.
- Before starting the thesis, satisfy all admission conditions, pass preparation and earn at least 76 CP across the three foundations and Data Science electives.
- Before presenting, earn all 84 CP from those modules. The six-month thesis is followed by a 30-minute presentation open to the university community.

The planner counts each allocated course once. Semester placement projects timing. Completion marks are self-reported. Only the University can verify admission conditions, compulsory courses, contracts and eligibility.

## Authority ladder (what wins on conflict)

1. **Official program rules** — pack `degrees/data-science/rules.json` → `src/degreeRules.ts` (2026 MSc DS CP targets)
2. **VV live** — `vorlesungsverzeichnis.unibas.ch` (existence, CP, semester, lecturer, exam, schedule, vvId)
3. **`vv_scrape_cache.json`** — scraped field snapshots
4. **`src/courses.ts`** — app catalog after validation passes

See **`coverage_policy.json`** for objids, synthetic IDs, CP preserve rules, and `lastVerified` stamp. Full verification workflow: **`COVERAGE_VERIFICATION_PLAN.md`**.

## Trust these

| File | Role |
|------|------|
| `src/courses.ts` | Live app catalog (81 courses) |
| `coverage_policy.json` | VV module objids, title/CP exceptions, stale watch list, verification metadata |
| `vv_module_manifest.json` | Complete Spring 2027 MSc Data Science module tree (43 entries / 25 unique courses, including cross-listings) |
| `vv_scrape_cache.json` | Best VV enrichment (status, vvId, schedule, exam, …). The 8 CP Jahreskurs is credited on Analysis I; Analysis II remains a 0-additional-CP continuation so the annual course is not double-counted. |
| `vv_msc_ds_official.json` | Live VV audit snapshot (66 detail pages, 2026-07-21). Re-run via `vv_msc_ds_official_scrape.cjs`. |
| `vv_audit_table.json` | Compact audit table derived from official scrape |
| `validate_all.cjs` | Official 120 CP MSc rules + example-outline arithmetic (`npm run validate`) |
| `validate_details.cjs` | Catalog title, CP, times and rooms vs `vv_module_manifest.json` (`npm run validate:details`) |

## Pipeline

```
scrape_and_apply_vv.cjs  ←  vv_scrape_cache.json
        ↓
  src/courses.ts
        ↓
  npm run validate
```

Run `npm run audit:modules` to regenerate the Spring 2027 module-tree snapshot (pass `--fall` for HS 2026), or `npm run refresh:modules` to also apply those fields to matching catalog courses.

Run `npm run audit:catalog` / `npm run refresh:catalog` to scrape **every** catalog course that has a VV id (admission, spring, irregular). Selected practical groups are kept when they still exist on VV. Spring 2027 is published (period `2026005`); its catalogue rows, dated meetings and the four new module-tree courses were refreshed on 2026-12-21. Courses without a Spring 2027 listing stay in the catalogue and are flagged stale.

## Freshness notes

- Irregular / biennial courses may carry older VV semester metadata; the UI flags irregular and biennial placements.
- Analysis I & II share similar Thu/Fri 08:15 slots by design (Jahreskurs).
- Lecture vs practical pairs often share a **title** but differ in CP — check the CP badge.
- The Spring 2027 module tree cross-lists 60876, 67924, 80946, and 80986; their foundation classification is therefore valid even when they also appear under Electives. The historical Fall 2026 tree also cross-listed 12246, 15731, 19300, 45401, and 66937.
- `course_evaluations.md` holds human/agent audit notes (VV coverage, stale offerings, module conflicts).

## Assessment dates panel

`src/assessments.ts` records a small set of dates verified against the official
VV offering for the selected term. Its Spring 2027 examples were checked on
11 December 2026. Do not copy dates from an older offering or infer a date
from the weekly schedule. Leave unsupported dates unconfirmed, keep dates VV
calls expected tentative, and group project-presentation windows as options
rather than individual appointments. This list is not used for recurring
teaching events, clashes, credits, or calendar export.


### Weekly VV drift audit

`npm run validate:details:live -- --report vv-drift.json` checks recurring
weekly slots and rooms. It compares tracked official sections separately and
also flags recurring catalogue slots that are no longer listed. Explicit
single-date meetings are not compared with the recurring header; weekly
blocks with a start and end date still are. It never rewrites the catalogue
or verifies individual meeting dates, enrolment, or calendar exports.
Exit 0 means clean or inconclusive (see the report status); 1 means confirmed
drift; 2 means a setup or internal error. An unavailable or unrecognized VV
page makes the run inconclusive, even if other pages returned differences.
When the stored snapshot or module listing identifies the section, the live
heading must match it; otherwise the check verifies the listing URL and course
number only.

The **Weekly VV drift** workflow can be run manually after it exists on the
default branch. Only a confirmed drift
run on the default branch can open or update the single `vv-drift` issue.
Manual runs on other branches leave a report artifact without writing issues.
