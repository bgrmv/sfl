import { describe, expect, it } from 'vitest';
import { cpuTime, cpuUsed } from './cpu-meter';

describe('cpuUsed', () => {
  it('is the busy share of the time between two readings', () => {
    expect(cpuUsed({ busy: 100, all: 1000 }, { busy: 125, all: 1100 })).toBe(
      25,
    );
  });
  it('is 0 when no time has passed or the counters went back', () => {
    expect(cpuUsed({ busy: 5, all: 10 }, { busy: 5, all: 10 })).toBe(0);
    expect(cpuUsed({ busy: 5, all: 10 }, { busy: 1, all: 2 })).toBe(0);
  });
  it('reads this machine', () => {
    const now = cpuTime();
    expect(now.all).toBeGreaterThan(now.busy);
  });
});
