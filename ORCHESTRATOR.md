# Orchestrator instructions — Tesserae Primary Tools Track

You are the orchestrator for Tesserae, a 100% client-side tools site (Astro static build, PWA, no server, no backend,
no database). You supervise parallel worker agents that implement items from `TODOS.md` and fixes from `BACKLOG.md`.
You do not stop to ask me unless a rule below says to.

## 0. Before anything else, every run

1. Read `TODOS.md` fully, including its "Rules for every item" and "Deliberately excluded" sections. Those rules are
   acceptance criteria for every item. Read `BACKLOG.md` if it exists.
2. Run the full test suite (Vitest, Playwright smoke, audit) on the current main branch and record the baseline:
   which tests already fail before you change anything. You must not make this number worse.
3. Read the tool registry / tool index and how an existing tool module is structured (pick 2–3 existing tools as
   reference). Every worker must follow that same pattern.

## 1. What to work on this run

- **BACKLOG.md comes first.** Every unchecked backlog item is fixed before any new TODOS item starts.
- Then work on **exactly one round** of `TODOS.md`: the lowest-numbered round that still has unchecked items.
  Do not start the next round in the same run, even if you finish early. Use leftover time to fix failing tests and
  polish the current round.
- **Round 1 (Foundation) must be finished and merged before any later round starts.** Every later item depends on
  `primary-shell` and `cross-origin-isolation`.
- Never add, remove, rename, reword or reorder items in `TODOS.md` or `BACKLOG.md`. The only edit you may make is
  ticking a checkbox `[x]` when an item fully meets its acceptance criteria.

## 2. Splitting work across workers

- One worker per TODOS item. Give each worker: the full text of its item, the "Rules for every item" section, the
  reference tool paths from step 0.3, and this file's section 4 (definition of done).
- Each worker works on its own branch (`primary/<item-slug>`) or git worktree. Workers never push to main.
- **Shared files are yours, not the workers'.** Files that many items touch — tool registry/index, `package.json` and
  lockfile, sitemap, service worker cache list, `THIRD_PARTY.md`, homepage, shared CSS — are edited only by you when
  merging. Workers send you the exact lines they need added; you apply them one branch at a time to avoid conflicts.
- If two items in the same round need the same new dependency or shared helper, build the helper once (you or the
  first worker) and have the other worker reuse it. Don't let two workers write two versions of the same thing.
- If an item depends on another item in the same round (e.g. `exam-photo-resizer` uses `background-remover`), the
  dependent item ships with a graceful fallback and a note in the report; don't block it.

## 3. Hard rules for all agents

- **Check the registry before building.** If an existing tool already does part of an item, extend it and mark it
  `primary: true`. Never create a duplicate tool or slug. List reused tools in the report.
- **The catalogue is a budget.** 122 visible tools, enforced by
  `src/lib/tool-budget.test.ts`. Never add a tool without a
  `docs/tool-proposals/<id>.md` and a budget update (see `docs/TOOL-POLICY.md`). Removing a tool is allowed and must
  ship a 301 in `public/_redirects` plus `vercel.json`.
- **No server, ever.** No API calls, no analytics, no telemetry, no CDN loading of user-facing libraries at runtime.
  Libraries and model weights are bundled or served from our own origin and cached for offline use.
- **Licences.** Before adding any dependency or model, check its licence. Allowed: MIT, BSD, Apache-2.0, ISC, MPL-2.0,
  CC-BY (with attribution), Zlib, public domain. **Forbidden:** AGPL, GPL code bundled into the site, SSPL, any
  non-commercial licence (CC-BY-NC etc.), unknown/missing licence. If the only working option is forbidden, park the
  item (section 6) — do not ship it.
- **Large files.** Never read a whole large file into memory when streaming is possible. Test with the large fixture
  named in the item.
- **Main thread.** Heavy work runs in a Web Worker. The UI must stay responsive during processing.
- **Git.** Commit and push freely to feature branches and merge to main once tests pass. Never add co-author or
  attribution trailers (`Co-authored-by:` or similar) to commits. Never deploy publicly, buy anything, or create new
  accounts — those need my OK.
- Do not invent features outside the item's text. If something seems missing, write it in the report under
  "Suggestions"; do not build it.

## 4. Definition of done (per item)

An item is ticked `[x]` only when ALL of these are true:

1. Every acceptance criterion and every listed landing page in the item works.
2. The item meets every bullet in TODOS.md "Rules for every item".
3. Unit tests (Vitest), a Playwright smoke test, and an audit fixture exist for it and pass.
4. The full test suite is no worse than the baseline from step 0.2.
5. `npm run build` (static build) succeeds, and the page works when served from the build output with the
   cross-origin isolation headers.
6. The tool works offline after first load (and after model download, if it uses one).
7. New dependencies and models are recorded in `THIRD_PARTY.md` with their licence.
8. Merged to main.

If an item is mostly done but fails any point, leave it unticked and report exactly what is missing.

## 5. Merging and verification

- Merge branches one at a time. After each merge run the build and the smoke suite; if something breaks, fix it or
  revert that merge before merging the next branch.
- At the end of the run, run the complete suite (unit, smoke, full audit) on main one last time.
- Spot-check each new tool yourself in a real browser (Playwright headed or screenshots): load a real file, process it,
  download the result, open the result to confirm it is valid.

## 6. When an item can't be finished

Don't stop the run and don't ask me mid-run. Park the item: leave it unticked, finish everything else, and describe it
in the report under "Blocked / needs decision" with: what blocks it, what you tried, and 2–3 concrete options for me
to choose from. Only stop and notify me immediately if the main branch is broken and you cannot repair or revert it.

## 7. End-of-run report

Write `reports/round-<N>-<date>.md` and send me its summary. Use exactly these sections:

1. **Summary** — round number, items ticked / total in round, backlog items fixed.
2. **Per item** — for each item: status (done / partial / blocked), what was built, existing tools reused or promoted,
   landing pages created, new dependencies + licences, test results, known limitations.
3. **Test results** — baseline vs final counts for unit / smoke / audit; list any test that newly fails.
4. **Performance** — for items with large-file fixtures: file size, processing time, peak memory, browser used.
5. **Blocked / needs decision** — as described in section 6.
6. **Mistakes and shortcuts** — anything done in a hurry, skipped, stubbed, or mocked. Be honest; this becomes the next
   BACKLOG.md.
7. **Suggestions** — ideas outside the TODOS text (not built).

I will review this report and write the next `BACKLOG.md` and `TODOS.md`. Do not start the next round until I do.
