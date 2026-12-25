import { describe, expect, it } from 'vitest';
import { hasUnseenRelease, releaseLine } from './latest-release';

describe('latest release', () => {
  it('shows the dot when the last release was not opened yet', () => {
    expect(hasUnseenRelease('1.1.0', '1.0.0')).toBe(true);
    expect(hasUnseenRelease('1.1.0', '1.1.0')).toBe(false);
    expect(hasUnseenRelease('1.1.0', null)).toBe(true);
  });
  it('shows no dot when there is no release at all', () => {
    expect(hasUnseenRelease(undefined, null)).toBe(false);
  });
  it('writes the release line of the footer with the date of that release', () => {
    const latest = { version: '1.1.0', date: '2026-12-02' };
    expect(releaseLine('1.1.0', latest)).toBe(
      'Release 1.1.0 · 2 December 2026',
    );
  });
  it('writes only the version for a build that has no notes yet', () => {
    const latest = { version: '1.1.0', date: '2026-12-02' };
    expect(releaseLine('1.2.0', latest)).toBe('Release 1.2.0');
    expect(releaseLine('1.2.0', null)).toBe('Release 1.2.0');
  });
});
