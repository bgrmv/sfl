import { describe, expect, it } from 'vitest';
import { environment as dev } from '../../environments/environment';
import { environment as prod } from '../../environments/environment.prod';
import { environment as staging } from '../../environments/environment.staging';
import { environment as test } from '../../environments/environment.unit';
import { FEATURE_KEYS } from './feature-catalog';
import { resolveFeatures } from './feature-flags';

describe('feature flags of the environments', () => {
  it.each([
    ['dev', dev],
    ['staging', staging],
    ['prod', prod],
    ['unit', test],
  ])('%s declares every catalog flag by the mask FF_<NAME>', (_name, env) => {
    expect(Object.keys(env.features).sort()).toEqual([...FEATURE_KEYS].sort());
    for (const key of FEATURE_KEYS) {
      expect(key).toMatch(/^FF_[A-Z0-9]+(_[A-Z0-9]+)*$/);
      expect(typeof env.features[key]).toBe('boolean');
    }
  });

  it('a flag missing from the environment means the block is off', () => {
    const flags = resolveFeatures({} as never);
    expect(Object.values(flags).some(f => f.enabled)).toBe(false);
  });
});
