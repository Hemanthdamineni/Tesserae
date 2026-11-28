# Tool policy

The catalogue is a fixed budget. Visible tools are capped at **122**
(`src/lib/tool-budget.test.ts`). Removing a tool is always allowed; adding one
is a reviewed product decision, not a code task.

## Adding a tool

Before writing code, open a proposal at `docs/tool-proposals/<id>.md` with:

```md
## Job

One sentence: what task the tool does that nothing else in the catalogue does.

## Demand

Why someone would search for it, or the concrete request that motivates it.
"I can imagine it being useful" is not demand.

## Overlap

Which existing tools come closest, and why they cannot do this job. Check
`src/lib/registry.ts`, the category page and the search index first.

## Test

The unit test file that will cover the run path, including its edge cases.
```

Then, in the same commit:

1. add the tool (meta + tool + test + content);
2. add the id to `src/lib/tool-budget.json`;
3. raise the cap in `src/lib/tool-budget.test.ts` by one.

Any of those missing fails `npm run test` (and therefore `npm run verify`).
Autonomous agents and loop runs cannot add a tool without all three.

## Removing a tool

1. Delete the meta, implementation, tests, content and tool-specific panels.
2. Add a 301 for `/tools/<id>` to `public/_redirects`, and mirror it in
   `vercel.json` (the registry test checks both sides).
3. Remove the id from `src/lib/tool-budget.json`; lower the cap in the test.
4. Update `docs/TOOLS.md` with `npm run docs:tools`.

Prefer redirecting to the closest surviving tool over `/tools`.

## Honesty

A tool may only claim what its code does. If a capability is not implemented,
the meta, content and landing page must say so. False claims are defects, not
marketing; see `reports/todos-verification-2026-11-16.md`.

## Dependencies and models

A new runtime dependency or model needs a row in `THIRD_PARTY.md` (licence,
source, purpose) and, for models, an entry in the runtime allow-list
(`src/lib/ml/licenses.ts`).
