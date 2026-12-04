import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';

describe('csv', () => {
  it('quotes commas, quotes and newlines', () => {
    const csv = toCsv([{ a: 'x, y', b: 'say "hi"', c: 'line\nbreak' }], [
      { header: 'A', value: (r) => r.a },
      { header: 'B', value: (r) => r.b },
      { header: 'C', value: (r) => r.c },
    ]);
    expect(csv).toBe('A,B,C\r\n"x, y","say ""hi""","line\nbreak"\r\n');
  });
  it('neutralises spreadsheet formulas but keeps negative numbers', () => {
    const csv = toCsv([{ a: '=HYPERLINK("x")', b: '-12' }], [{ header: 'A', value: (r) => r.a }, { header: 'B', value: (r) => r.b }]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(',-12');
  });
  it('writes a preamble', () => {
    expect(toCsv([], [{ header: 'A', value: () => 1 }], ['Synthetic data'])).toBe('# Synthetic data\r\nA\r\n');
  });
});
