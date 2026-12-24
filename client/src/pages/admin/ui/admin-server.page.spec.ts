import { TestBed } from '@angular/core/testing';
import type { ServerHistory, ServerStatus } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ServerLoadService } from '../api/server-load.service';
import { AdminServerPageComponent } from './admin-server.page';

const GB = 1024 ** 3;
const status = (usedGb = 8): ServerStatus => ({
  at: '2026-12-24T10:00:00.000Z',
  uptime: 10 * 24 * 3600,
  cpu: { cores: 2, used: 12.4, load: [0.1, 0.2, 0.3] },
  memory: { total: 4 * GB, used: GB },
  app: { memory: GB / 4, limit: GB / 2, uptime: 3600 },
  disk: { total: 50 * GB, used: usedGb * GB, free: (50 - usedGb) * GB },
  media: {
    dir: '/data/media',
    originals: { files: 2, bytes: GB },
    copies: { files: 8, bytes: GB },
    avatars: { files: 0, bytes: 0 },
    videos: { files: 0, bytes: 0 },
    unknown: { files: 0, bytes: 0 },
    limit: 15 * GB,
  },
  database: { storage: GB / 8, indexes: 0 },
});
const io = { netIn: 1024, netOut: 512, diskRead: 0, diskWrite: 2048 };
const history: ServerHistory = {
  step: 10,
  points: [
    { at: '2026-12-24T09:50:00.000Z', cpu: 5, memory: 25, disk: 16, ...io },
    { at: '2026-12-24T10:00:00.000Z', cpu: 12, memory: 26, disk: 16, ...io },
  ],
};

function setup(
  answer = of(status()) as ReturnType<ServerLoadService['status']>,
) {
  const api = {
    status: vi.fn(() => answer),
    history: vi.fn(() => of(history)),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: ServerLoadService, useValue: api }],
  });
  const fixture = TestBed.createComponent(AdminServerPageComponent);
  fixture.detectChanges();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (name: string) => {
    [...el.querySelectorAll('button')]
      .find(b => b.textContent?.trim() === name)!
      .click();
    fixture.detectChanges();
    fixture.detectChanges();
  };
  const rows = () =>
    [...el.querySelectorAll('caption')]
      .map(c => c.closest('table')!)
      .flatMap(t => [...t.querySelectorAll('tbody tr')])
      .map(r => r.textContent!.replace(/\s+/g, ' ').trim());
  return { el, api, click, rows, fixture };
}

describe('AdminServerPageComponent', () => {
  it('shows the disk, the memory and the processor, and a graph of each', () => {
    const { el } = setup();
    expect(
      [...el.querySelectorAll('.tiles .v')].map(v => v.textContent),
    ).toEqual(['2.0 GB', '16%', '25%', '12%', '256 MB']);
    expect(el.querySelectorAll('sfl-usage-chart')).toHaveLength(5);
    expect(el.querySelector('[role=alert]')).toBeNull();
  });

  it('ten years: only the copies with the videos on YouTube fit', () => {
    const [all, clips, copies] = setup().rows();
    expect(all).toContain('VPS EXTRA');
    expect(clips).toContain('VPS POWER');
    expect(copies).toContain('On the disk of today');
    expect(all).toContain('MEDIA_LIMIT_GB must be raised');
    expect(copies).not.toContain('MEDIA_LIMIT_GB');
  });

  it('the calculator counts again when a number changes', () => {
    const { el, rows, fixture } = setup();
    const weeks = el.querySelector<HTMLInputElement>('#plan-weeks')!;
    weeks.value = '52';
    weeks.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(rows()[0]).toContain('On the disk of today');
  });

  it('warns when the disk is 80% full', () => {
    const { el } = setup(of(status(40)));
    expect(el.querySelector('[role=alert]')!.textContent).toContain('80% full');
  });

  it('asks the history of the chosen range', () => {
    const { api, click } = setup();
    expect(api.history).toHaveBeenLastCalledWith('hour');
    click('Month');
    expect(api.history).toHaveBeenLastCalledWith('month');
  });

  it('a failure is told, and Refresh asks again', () => {
    const { el, api, click } = setup(throwError(() => new Error('no')));
    expect(el.querySelector('[role=alert]')!.textContent).toContain('Refresh');
    click('Refresh');
    expect(api.status).toHaveBeenCalledTimes(2);
  });

  it('asks again every minute, and stops with the page', () => {
    vi.useFakeTimers();
    try {
      const { api, fixture } = setup();
      vi.advanceTimersByTime(60_000);
      fixture.detectChanges();
      expect(api.status).toHaveBeenCalledTimes(2);
      fixture.destroy();
      vi.advanceTimersByTime(120_000);
      expect(api.status).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
