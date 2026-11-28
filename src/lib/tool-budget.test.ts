import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { VISIBLE_TOOLS } from './registry';

/**
 * The catalogue is a budget, not an append-only list. Growth is an explicit,
 * reviewable act: a new visible tool needs a written proposal
 * (docs/tool-proposals/<id>.md), a baseline update in src/lib/tool-budget.json,
 * and a raised cap below — all in the same commit. Removals must update the
 * baseline too, so the count never drifts silently.
 *
 * See docs/TOOL-POLICY.md.
 */
const budget = JSON.parse(readFileSync('src/lib/tool-budget.json', 'utf8')) as { ids: string[] };
const budgeted = new Set(budget.ids);
const visible = new Set(VISIBLE_TOOLS.map((t) => t.meta.id));

describe('tool budget', () => {
  it('matches the committed baseline exactly', () => {
    const added = [...visible].filter((id) => !budgeted.has(id)).sort();
    const removed = [...budgeted].filter((id) => !visible.has(id)).sort();
    expect(
      added,
      `new tools without a budget entry: ${added.join(', ')}. Add docs/tool-proposals/<id>.md and update src/lib/tool-budget.json.`,
    ).toEqual([]);
    expect(
      removed,
      `baseline lists tools that no longer exist: ${removed.join(', ')}. Remove them from src/lib/tool-budget.json.`,
    ).toEqual([]);
  });

  it('stays within the approved cap', () => {
    // Raising this number is the approval step; it must come with a proposal
    // file for each added tool and a matching baseline update.
    expect(visible.size).toBeLessThanOrEqual(122);
  });
});
