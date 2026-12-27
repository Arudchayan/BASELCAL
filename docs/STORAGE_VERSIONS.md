# Storage version audit

All browser persistence lives in `src/planStorage.ts` (admission/unlock keys in
`src/studentConfig.ts`). Current plan version: **v7**
(`PLAN_STORAGE_VERSION = 7`). Per-programme keys carry the version and the
programme id, e.g. `basel-plan-v7:data-science`.

Share/export is **not** a storage key. After #18, writers emit a v1
`kind: "baselcal-plan"` JSON blob (`exportPlanPayload` / `#p=` hash). That is
an interchange format, not a `localStorage` slot. This inventory lists only
keys the running app actually reads or writes.

## Key inventory

| Key | Since | Shape | Migrated forward? |
|-----|-------|-------|-------------------|
| `basel-plan-v7:<programme>` | v7 (current) | `{ s1..s4: (id \| { id, allocatedModule })[] }` | n/a (live) |
| `basel-start-term-v1:<programme>` | #33 | known term id, e.g. `"spring-2027"` (raw string without JSON quotes); absent means Fall 2026 | n/a; no changes to v7 plan bytes |
| `basel-completed-v1:<programme>` | #42 | `Record<courseId, true>` (only planned courses) | n/a (no legacy marks) |
| `basel-notes-v7:<programme>` | v7 | `Record<courseId, note>` | n/a (live) |
| `basel-shortlist-v7:<programme>` | v7 | `string[]` (course ids) | n/a (live) |
| `basel-ds-plan-v6` | v6 | same shape as v7 (added `allocatedModule` refs) | **yes** — copied to `basel-plan-v7:data-science` when the v7 slot is empty |
| `basel-ds-plan-v5` | v5 | `{ s1..s4: string[] }` (bare ids, no allocations) | **yes** — same carry-forward as v6 |
| `basel-ds-plan-v4` | v4 | presumed `{ s1..s4: string[] }` | retained as-is |
| `basel-ds-plan-v3` | v3 | unversioned-era shape, exact schema unknown | retained as-is |
| `basel-ds-plan-v2` | v2 | unversioned-era shape, exact schema unknown | retained as-is |
| `basel-ds-plan` | v1 | unversioned-era shape, exact schema unknown | retained as-is |
| `basel-ds-notes` | unversioned | `Record<courseId, note>` | **yes** — copied to the v7 notes slot when empty |
| `basel-ds-shortlist` | unversioned | `string[]` | **yes** — copied to the v7 shortlist slot when empty |
| `basel-ds-theme` | unversioned | `"light" \| "dark"` | n/a (theme is not versioned; read in place) |
| `basel-ds-admission-target` | unversioned | integer string, clamped `[0, 30]` | n/a (global; not per-programme) |
| `basel-active-programme-v1` | — | programme id | n/a (selector, not plan data) |
| `baselcal-home-v1` | — | campus-map home pin | n/a (not plan data) |
| `basel-ds-unlock-v1` (sessionStorage) | — | owner-unlock flag / overlay | n/a (session-scoped by design) |
| `basel-plan-v7:<programme>:recovery` | #242 | Original text of a plan that could not be fully restored | Removed on sign-out |
| `basel-legacy-plan-retained` | #242 | Marker for a legacy plan that differs from the current board | Prevents stale restoration after clearing |

## Migration and recovery

Only Data Science reads legacy keys. When the current slot is missing or contains four empty arrays, the newest available v6 or v5 board can migrate into it. An unreadable slot is protected. Legacy notes and wishlists move into unset slots. The app deletes a legacy value only after verifying that the destination contains the same bytes. Distinct old boards remain in storage with a migration marker. Versions 1 through 4 have no reliable decoder and remain untouched until sign-out or browser cleanup.

The plan loader accepts partial semester maps. If the map is unreadable, it opens an empty board. If a course has disappeared or is duplicated, the loader keeps the valid placements. Before writing back in either case, the app preserves the original text under the recovery key. The recovery notice offers a local download. If another original already occupies the slot or saving fails, the app keeps the primary value untouched and warns that changes may not persist. Download both originals and export the current plan before clearing storage.

## File import

Supported inputs include portable v1 exports, legacy version 2 and 3 files and bare semester maps. A 5 MiB file limit and a maximum of 2,048 placements bound the work. A file consisting entirely of unknown courses is rejected. An intentionally empty board requires explicit confirmation. The preview checks the plan, marks, notes, wishlist, term and admission target again before applying changes. This is a best-effort check across tabs. Browser storage does not provide atomic writes across keys.

## Course completion (#42)

Completion is self-reported and scoped to the active programme. No grade is
stored. Removing a course removes its completion mark; Undo restores both. Sign
out clears the completion keys. The existing v1 interchange optionally carries
`completed` (JSON downloads default on, share links default off). Omitting that
field imports a plan without marks, so prior marks cannot leak into a replacement.
A JSON fallback opened from Share follows Share’s opt-in. Completion edits change
only the relevant marks, and other tabs refresh their displayed marks on storage
events. Web Locks serialize mark changes across tabs where supported.

## Start term (#33)

The optional v1 export/share field `startTerm` travels with the plan. Older files and links
without it use Fall 2026. Unknown saved IDs fall back to Fall 2026; unknown incoming
IDs are rejected before replacing a plan. Sign-out clears the term preference.
