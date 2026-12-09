import { describe, expect, it } from 'vitest';
import {
  clearPinnedTools,
  isToolPinned,
  PINNED_TOOLS_KEY,
  PINNED_TOOLS_LIMIT,
  readPinnedTools,
  togglePinnedTool,
  type PinnedTool,
} from './pinned-tools';
const tool = (id: string): PinnedTool => ({ id, name: id, href: `/tools/${id}` });
function fakeStorage(
  initial?: string | null,
  options: { failRead?: boolean; failWrite?: boolean } = {},
) {
  let value = initial ?? null;
  return {
    getItem: (key: string) => {
      if (options.failRead) throw new Error('blocked');
      return key === PINNED_TOOLS_KEY ? value : null;
    },
    setItem: (key: string, next: string) => {
      if (options.failWrite) throw new Error('full');
      if (key === PINNED_TOOLS_KEY) value = next;
    },
    removeItem: (key: string) => {
      if (key === PINNED_TOOLS_KEY) value = null;
    },
    snapshot: () => value,
  };
}
describe('pinned tools', () => {
  it('returns an empty list for missing, malformed or non-array values', () => {
    expect(readPinnedTools(null)).toEqual([]);
    expect(readPinnedTools(fakeStorage('not json'))).toEqual([]);
    expect(readPinnedTools(fakeStorage('{"id":"base64"}'))).toEqual([]);
  });
  it('drops malformed entries and de-duplicates ids', () => {
    const raw = JSON.stringify([tool('base64'), { id: 'broken' }, tool('base64'), tool('hash')]);
    expect(readPinnedTools(fakeStorage(raw))).toEqual([tool('base64'), tool('hash')]);
  });
  it('caps the list at the limit', () => {
    const raw = JSON.stringify(Array.from({ length: 20 }, (_, i) => tool(`t${i}`)));
    expect(readPinnedTools(fakeStorage(raw))).toHaveLength(PINNED_TOOLS_LIMIT);
  });
  it('toggles a tool on and off', () => {
    const storage = fakeStorage();
    expect(togglePinnedTool(storage, tool('base64'))).toEqual([tool('base64')]);
    expect(isToolPinned(storage, 'base64')).toBe(true);
    expect(togglePinnedTool(storage, tool('base64'))).toEqual([]);
    expect(isToolPinned(storage, 'base64')).toBe(false);
  });
  it('puts a new pin first and caps the list', () => {
    const storage = fakeStorage(
      JSON.stringify(Array.from({ length: PINNED_TOOLS_LIMIT }, (_, i) => tool(`t${i}`))),
    );
    const next = togglePinnedTool(storage, tool('new'));
    expect(next).toHaveLength(PINNED_TOOLS_LIMIT);
    expect(next[0]).toEqual(tool('new'));
  });
  it('clears every pin', () => {
    const storage = fakeStorage(JSON.stringify([tool('base64')]));
    expect(clearPinnedTools(storage)).toEqual([]);
    expect(storage.snapshot()).toBeNull();
  });
  it('survives a blocked store', () => {
    expect(readPinnedTools(fakeStorage(null, { failRead: true }))).toEqual([]);
    const blocked = fakeStorage(null, { failWrite: true });
    expect(togglePinnedTool(blocked, tool('base64'))).toEqual([tool('base64')]);
    expect(blocked.snapshot()).toBeNull();
    expect(readPinnedTools(undefined)).toEqual([]);
  });
});
