# Contributing

## Setup

```bash
npm install
npm run dev
```

Do not put personal plans, home addresses, or admission letters in `src/`. Use `config/student.local.json` (gitignored) or the `STUDENT_CONFIG` env var. See `.env.example`.

## Reporting an issue or opening a PR

- Use the [bug report](https://github.com/Arudchayan/BASELCAL/issues/new?template=bug_report.yml) with reproduction steps, browser details, and an optional synthetic plan export.
- For catalogue mistakes, use the [course data correction form](https://github.com/Arudchayan/BASELCAL/issues/new?template=data_error.yml) and link the exact official VV offering.
- Use the [pull request template](.github/PULL_REQUEST_TEMPLATE.md). Record the commands and results, add screenshots for UI changes or official URLs for data changes, and wait for an independent exact-head PASS comment before merging.
- [Dependabot](.github/dependabot.yml) checks npm weekly and GitHub Actions monthly. npm minor and patch updates are grouped separately for development and runtime packages; major updates remain separate.

## Checks before a PR

```bash
npm run validate
npm run validate:details
npm run lint
npm run build
npm test
```

`npm run validate` already includes the time/room snapshot check. Use `npm run validate:details:live` when you want to scrape live VV pages.

`npm test` starts Vite with `BASELCAL_DISABLE_STUDENT_CONFIG=1` so CI matches a generic checkout.

## Catalog and rules

- Official MSc targets live in `degree_rules.json` (120 CP). Admission (Auflagen) is runtime/config: integer **[0, 30]**, default 0; above 30 is excluded. Grand total = 120 + Auflagen only.
- Course catalog: `src/courses.ts`. Keep module tags consistent with ID prefixes.
- Public sample outline: `src/examplePlan.json`. It must keep `npm run validate` green.
- Do not treat the example outline as an official recommendation.

## Product rules

- Keep validation honest. No fake AI branding.
- Export JSON must include the unofficial-planner disclaimer.
- Spring 2027 catalog data is reconciled against the published VV; Fall 2027 and later offerings are provisional.
