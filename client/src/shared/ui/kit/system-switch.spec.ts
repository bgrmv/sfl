import { TestBed } from '@angular/core/testing';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { beforeEach, describe, expect, it } from 'vitest';
import { SystemSwitchComponent } from './system-switch';

const render = (season: string | number) => {
  const fixture = TestBed.createComponent(SystemSwitchComponent);
  fixture.componentRef.setInput('season', season);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
};

describe('SystemSwitchComponent (S10.127)', () => {
  beforeEach(() => localStorage.clear());

  it('a season before S26/27 has no switch: one system', () => {
    expect(render('2026').el.querySelector('sfl-segmented')).toBeNull();
  });

  it('a season from S26/27 and the career switch the system', () => {
    expect(render('all').el.querySelector('sfl-segmented')).not.toBeNull();
    const { el, fixture } = render(2027);
    const positional = [...el.querySelectorAll('button')].find(
      b => b.textContent?.trim() === 'Positional',
    )!;
    positional.click();
    fixture.detectChanges();
    expect(TestBed.inject(RatingSystemStore).system()).toBe('Positional');
  });
});
