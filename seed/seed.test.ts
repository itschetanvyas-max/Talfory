import { describe, expect, it } from 'vitest';
import { generateSeed } from './generate';
import committed from '../src/data/demo/seed.json';

describe('synthetic seed', () => {
  const { seed } = generateSeed();
  it('has the specified volumes', () => {
    expect(seed.market.professionals).toHaveLength(50);
    expect(seed.market.companies).toHaveLength(20);
    expect(seed.market.companySignals).toHaveLength(100);
    expect(seed.market.predictions.filter((p) => p.is_current)).toHaveLength(50);
    expect(seed.org.jobs).toHaveLength(10);
  });
  it('labels every record as synthetic', () => {
    expect(seed.market.professionals.every((p) => p.is_synthetic)).toBe(true);
    expect(seed.market.companies.every((c) => c.is_synthetic && c.website?.endsWith('.example'))).toBe(true);
    expect(seed.market.companySignals.every((s) => s.is_synthetic && s.source_url === null)).toBe(true);
  });
  it('is deterministic and matches the committed file', () => {
    expect(JSON.stringify(seed)).toBe(JSON.stringify(committed));
  });
});
