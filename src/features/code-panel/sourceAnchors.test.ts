import { describe, expect, it } from 'vitest';
import { parseSourceAnchors } from '@/core';

describe('parseSourceAnchors', () => {
  it('strips //@anchor comments and records 1-based line numbers', () => {
    const raw = [
      'function f() {',
      '  const x = 1; //@init',
      '  return x; //@done',
      '}',
    ].join('\n');

    const parsed = parseSourceAnchors(raw);
    expect(parsed.code).not.toContain('//@');
    expect(parsed.lines).toHaveLength(4);
    expect(parsed.anchors).toEqual({ init: 2, done: 3 });
    expect(parsed.lines[1]).toBe('  const x = 1;');
  });

  it('throws on duplicate anchor names', () => {
    const raw = ['a(); //@dup', 'b(); //@dup'].join('\n');
    expect(() => parseSourceAnchors(raw)).toThrow(/Duplicate source anchor/);
  });
});
