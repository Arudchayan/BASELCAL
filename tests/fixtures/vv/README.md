# Recorded Vorlesungsverzeichnis parser fixtures

Fetched 2026-12-12 from the public University of Basel catalogue. These are parser inputs, not current planning data. The excerpts retain the original relevant tables, headings and link targets. Scripts, navigation, unrelated page content, form fields, tracking attributes and email addresses were removed. No cookies, session state or authenticated data are included.

| File | Public source |
| --- | --- |
| detail-301984.html | https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=301984 |
| detail-301992.html | https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=301992 |
| detail-301993.html | https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=301993 |
| detail-302747.html | https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=302747 |
| detail-285934.html | https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=285934 (historical offer) |
| search-15731.html | https://vorlesungsverzeichnis.unibas.ch/en/course-directory?periode=2026004&search=1&keyword=15731 |
| module-systems.html | https://vorlesungsverzeichnis.unibas.ch/en/semester-program?periode=2026004&hid=289451 (Systems Foundations; recorded public subtree response rendered with the site's Fancytree markup) |

The module response is the site's `getSubTree` call for parent 1764, level 3, period 2026004 and program 289451. `catalog-audit.json` is the unmodified pre-refactor CLI output on the 301992 fixture with a fixed clock and a one-course scratch catalogue.

Run `npm run test:scrapers` with Playwright Chromium already installed. It makes no network calls. Set `VV_TEST_CHROMIUM` to an installed Chromium executable if Test Chromium is not in Playwright's cache.
