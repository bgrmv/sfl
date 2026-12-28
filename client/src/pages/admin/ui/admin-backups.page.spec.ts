import { TestBed } from '@angular/core/testing';
import type { BackupDump, BackupStatus } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BackupsService } from '../api/backups.service';
import { AdminBackupsPageComponent } from './admin-backups.page';

const MB = 1024 ** 2;
const dump = (day: number, extra: Partial<BackupDump> = {}): BackupDump => ({
  name: `sfl-2026-12-${day}-030000.archive.gz.age`,
  at: `2026-12-${day}T03:00:00.000Z`,
  reason: 'schedule',
  size: 2 * MB,
  sha256: 'x',
  collections: { games: 120, players: 48 },
  verified: true,
  ...extra,
});
const state = (extra: Partial<BackupStatus> = {}): BackupStatus => ({
  enabled: true,
  running: false,
  nextAt: '2026-12-29T03:00:00.000Z',
  verifiedAt: '2026-12-28T03:00:00.000Z',
  stale: false,
  lastError: null,
  used: 4 * MB,
  free: 1000 * MB,
  dumps: [
    dump(28),
    dump(27, { reason: 'predeploy', verified: false, error: 'games: lost' }),
    dump(26, { size: 0, verified: false, error: 'mongodump failed' }),
  ],
  ...extra,
});

function setup(
  answer: ReturnType<BackupsService['status']> = of(state()),
  create: ReturnType<BackupsService['create']> = of(null),
) {
  const api = {
    status: vi.fn(() => answer),
    create: vi.fn(() => create),
    download: vi.fn(() => of(new Blob(['x']))),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: BackupsService, useValue: api }],
  });
  const fixture = TestBed.createComponent(AdminBackupsPageComponent);
  const stable = () => {
    fixture.detectChanges();
    fixture.detectChanges();
  };
  stable();
  const el = fixture.nativeElement as HTMLElement;
  const buttons = (name: string) =>
    [...el.querySelectorAll('button')].filter(
      b => b.textContent?.trim() === name,
    );
  const click = (name: string) => {
    buttons(name)[0].click();
    stable();
  };
  const rows = () =>
    [...el.querySelectorAll('tbody tr')].map(r =>
      r.textContent!.replace(/\s+/g, ' ').trim(),
    );
  return { el, api, buttons, click, rows, stable, fixture };
}

describe('AdminBackupsPageComponent', () => {
  it('lists the dumps with the reason, the size and the result of the check', () => {
    const { rows } = setup();
    const [ok, unchecked, failed] = rows();
    expect(ok).toContain('28 December 2026');
    expect(ok).toContain('Schedule');
    expect(ok).toContain('2 MB');
    expect(ok).toContain('Checked');
    expect(unchecked).toContain('Deploy');
    expect(unchecked).toContain('games: lost');
    expect(failed).toContain('mongodump failed');
  });

  it('offers Download only for a dump with a file', () => {
    expect(setup().buttons('Download')).toHaveLength(2);
  });

  it('downloads the file of the row', () => {
    const open = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    const { api, click } = setup();
    click('Download');
    expect(api.download).toHaveBeenCalledWith(dump(28).name);
    expect(open).toHaveBeenCalled();
    open.mockRestore();
  });

  it('opens the collections of a row', () => {
    const { el, click } = setup();
    expect(el.textContent).not.toContain('players');
    click('Show collections');
    expect(el.textContent).toContain('players');
    expect(el.textContent).toContain('48');
  });

  it('tells the state in one line and warns about a stale copy and an error', () => {
    const fine = setup().el.textContent!;
    expect(fine).toContain('Next by schedule');
    expect(fine).toContain('4 MB');
    TestBed.resetTestingModule();
    const { el } = setup(
      of(
        state({
          stale: true,
          lastError: { at: '2026-12-28T03:00:00.000Z', text: 'no database' },
        }),
      ),
    );
    const alerts = [...el.querySelectorAll('[role=alert]')].map(
      a => a.textContent,
    );
    expect(alerts.join()).toContain('older than 26 hours');
    expect(alerts.join()).toContain('no database');
  });

  it('the button starts a dump and asks the state again', () => {
    const { api, click } = setup();
    click('Create database dump');
    expect(api.create).toHaveBeenCalled();
    expect(api.status).toHaveBeenCalledTimes(2);
  });

  it('the button is off while a dump runs, and the page asks until it ends', () => {
    vi.useFakeTimers();
    try {
      const { api, buttons, fixture } = setup(of(state({ running: true })));
      expect(buttons('Create database dump')[0].disabled).toBe(true);
      vi.advanceTimersByTime(3000);
      fixture.detectChanges();
      expect(api.status).toHaveBeenCalledTimes(2);
      fixture.destroy();
      vi.advanceTimersByTime(30_000);
      expect(api.status).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a failure is told, and Refresh asks again', () => {
    const { el, api, click } = setup(throwError(() => new Error('no')));
    expect(el.querySelector('[role=alert]')!.textContent).toContain('Refresh');
    click('Refresh');
    expect(api.status).toHaveBeenCalledTimes(2);
  });
});
