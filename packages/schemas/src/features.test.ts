import { describe, expect, it } from 'vitest';
import { FORMER_FLAG_NAMES } from './feature-renames.js';
import { FEATURE_KEYS } from './features.js';
import { featureFlagSchema, FIXED_FEATURES } from './schemas.js';

describe('the names of the flags (S10.217)', () => {
  it('every name says where the flag works: ADMIN or PUBLIC', () => {
    expect(
      FEATURE_KEYS.filter(key => !/^FF_(ADMIN|PUBLIC)_[A-Z0-9_]+$/.test(key)),
    ).toEqual([]);
    for (const key of FEATURE_KEYS)
      expect(featureFlagSchema.safeParse(key).success, key).toBe(true);
  });

  it('a former name leads to one flag and is not a name of today', () => {
    const former = Object.values(FORMER_FLAG_NAMES);
    expect(new Set(former).size).toBe(former.length);
    expect(former.filter(name => name in FORMER_FLAG_NAMES)).toEqual([]);
    expect(former.filter(name => FEATURE_KEYS.includes(name as never))).toEqual(
      [],
    );
  });

  it('the fixed flags exist', () => {
    for (const key of FIXED_FEATURES) expect(FEATURE_KEYS).toContain(key);
  });
});
