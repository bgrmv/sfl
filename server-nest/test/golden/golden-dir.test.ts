import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { findGoldenDir, NO_GOLDEN_DATA } from './golden-dir';

describe('where the golden tests take the data (S2.11)', () => {
  let dumps: string;

  const copy = (name: string, file = 'prod.games.json') => {
    const dir = join(dumps, name);
    mkdirSync(dir);
    writeFileSync(join(dir, file), '[]');
    return dir;
  };

  beforeEach(() => {
    dumps = mkdtempSync(join(tmpdir(), 'sfl-golden-'));
  });
  afterEach(() => rmSync(dumps, { recursive: true, force: true }));

  it('takes the newest anonymized copy that has the games', () => {
    copy('prod-2026-11-12-anonymized');
    const newest = copy('prod-2026-12-23-2339-anonymized');
    copy('prod-2026-12-22-0907-anonymized');
    copy('prod-2026-12-24-0800-anonymized', 'prod.users.json');
    copy('prod-2026-12-25-0800-raw');

    expect(findGoldenDir('', dumps)).toBe(newest);
  });

  it('without a copy there is no folder, and the reason names what to do', () => {
    expect(findGoldenDir('', dumps)).toBeNull();
    expect(findGoldenDir('', join(dumps, 'absent'))).toBeNull();
    expect(NO_GOLDEN_DATA).toMatch(/NOT checked.*_dumps.*SFL_GOLDEN_DIR/s);
  });

  it('takes the folder of SFL_GOLDEN_DIR, and fails when it has no games', () => {
    copy('prod-2026-12-23-2339-anonymized');
    const chosen = copy('mine');

    expect(findGoldenDir(chosen, dumps)).toBe(chosen);
    expect(() => findGoldenDir(join(dumps, 'typo'), dumps)).toThrow(
      /SFL_GOLDEN_DIR.*prod\.games\.json/,
    );
  });
});
