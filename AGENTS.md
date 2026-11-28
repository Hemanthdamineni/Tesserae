# Agent and contributor rules

Read `docs/TOOL-POLICY.md`, `docs/ADDING-A-TOOL.md` and `docs/TESTING.md` before
changing the catalogue.

## Hard rules

- **The catalogue is a budget.** Visible tools are capped by
  `src/lib/tool-budget.json` and enforced by `src/lib/tool-budget.test.ts`.
  Never add a tool without a proposal in `docs/tool-proposals/<id>.md`, a
  budget entry, and an explicit request that needs it.
- **No speculative tools.** "It might be useful" is not demand. State the job,
  the overlap with existing tools, and the test that proves it works.
- **Copy matches code.** Landing pages, meta summaries and articles may only
  claim what the implementation does. If a capability is missing, say so or
  link to the tool that has it — do not invent it.
- **Deletions are complete.** Removing a tool means deleting its files, adding a
  301 in `public/_redirects` and `vercel.json`, updating the budget and
  `related` ids, and regenerating `docs/TOOLS.md`.
- **Dependencies are reviewed.** Permissive licences only (MIT/ISC/BSD/
  Apache-2.0), a row in `THIRD_PARTY.md`, and for models an entry in
  `src/lib/ml/licenses.ts`.
- **No network from tools** unless declared in `meta.privacy.network` and added
  to the e2e allow-list.

## Verification

Run `npm run verify` before declaring work done — it includes the catalogue
audit (`test:audit`); use `npm run verify:fast` only while iterating. During multi-file work, run the
targeted test file for the code you touched; do not run the full suite between
edits.
