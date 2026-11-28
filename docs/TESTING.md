# Testing

Every change is checked by the same commands a maintainer runs locally.

| Command                 | Covers                                              |
| ----------------------- | --------------------------------------------------- |
| `npm run check`         | TypeScript + Astro diagnostics, 0 errors allowed    |
| `npm run lint`          | ESLint                                              |
| `npm run format:check`  | Prettier                                            |
| `npm run docs:check`    | `docs/TOOLS.md` matches the registry                |
| `npm test`              | Vitest unit + contract + registry tests             |
| `npm run test:coverage` | Same suite with V8 coverage (CI)                    |
| `npm run build`         | Vendor-file checks + static build                   |
| `npm run bundle:check`  | Chunk-size budget                                   |
| `npm run test:e2e`      | Playwright smoke, workbench, privacy, a11y          |
| `npm run test:audit`    | Playwright catalogue audit (sharded in CI)          |
| `npm run verify`        | everything above, including the catalogue audit     |
| `npm run verify:fast`   | everything except the catalogue audit (~6 min less) |

## Unit tests

Co-locate tests with the code: `src/tools/<category>/<id>.test.ts` for tools,
`src/lib/*.test.ts` for library code, `src/components/**/*.test.ts` for panels.
jsdom is the default environment.

`npm run test:coverage` enforces floors in `vitest.config.ts` (statements 78,
branches 68, functions 78, lines 79 — about 4 points under the 2026-11-28
baseline). A change that drops below a floor fails the run; add tests rather
than lowering the floor.

Cover a normal case with a known-good value, empty input, invalid input
(`ToolError`), and every option branch. Pure helpers (`<id>.core.ts`) are the
cheapest place to test logic; keep DOM and canvas work thin.

Contract and registry tests are the guardrails: a tool must keep its meta shape,
its summary under 120 characters, valid `related` ids, and 3–5 article sections.

## End-to-end tests

`e2e/*.spec.ts` drives the built site with Playwright (chromium). Every tool
page must render a working workbench; `e2e/privacy.spec.ts` fails any tool that
declares `network: 'none'` but makes a cross-origin request.

`npm run test:audit` drops a real fixture on every tool page, clicks its first
example and asserts a result or a friendly error, so tool runtime changes need
it. It prints `audited=… passed=… expected=… skipped=… realFailures=…`; any
`realFailures` above zero fails the run. `verify` runs it last; `verify:fast`
skips it while iterating. An allowlist entry is only for a tool the generic
audit cannot drive (password, drawn region, model download), never to hide a
failure.

## What not to test

Wiring, echoed strings, source text, and incidental defaults. If a test would
still pass after the feature is deleted, it is not a test.
