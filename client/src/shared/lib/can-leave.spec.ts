import { firstValueFrom, isObservable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { canLeaveGuard, type CanLeave } from './can-leave';

const run = (page: CanLeave | null) =>
  canLeaveGuard(page as CanLeave, null as never, null as never, null as never);

describe('canLeaveGuard (S10.144)', () => {
  it('lets the page decide', async () => {
    expect(run({ canLeave: () => true })).toBe(true);
    expect(run({ canLeave: () => false })).toBe(false);
    const asked = run({ canLeave: () => of(false) });
    expect(isObservable(asked)).toBe(true);
    expect(await firstValueFrom(asked as never)).toBe(false);
  });

  it('a page that is not there does not stop the leave', () => {
    expect(run(null)).toBe(true);
  });
});
