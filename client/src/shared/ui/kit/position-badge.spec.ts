import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PositionBadgeComponent } from './position-badge';

function render(role: string | null, detail: string | null = null) {
  const fixture = TestBed.createComponent(PositionBadgeComponent);
  fixture.componentRef.setInput('role', role);
  fixture.componentRef.setInput('detail', detail);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-position-badge (S10.88)', () => {
  it('shows the code of the direction, its icon and the full name', () => {
    const el = render('DEF', 'LB');
    expect(el.textContent).toContain('LB');
    expect(el.querySelector('[title]')?.getAttribute('title')).toBe(
      'Left-back (Defender)',
    );
    expect(el.querySelector('.k-visually-hidden')?.textContent).toBe(
      'Left-back (Defender)',
    );
    expect(el.querySelector('svg')).not.toBeNull();
  });

  it('shows the role when there is no direction', () => {
    const el = render('FWD');
    expect(el.textContent).toContain('FWD');
    expect(el.querySelector('.k-visually-hidden')?.textContent).toBe('Forward');
  });

  it('ignores a direction that does not belong to the role', () => {
    const el = render('MID', 'LB');
    expect(el.querySelector('.k-visually-hidden')?.textContent).toBe(
      'Midfielder',
    );
  });

  it('shows an unknown code as it is instead of crashing (data before the migration)', () => {
    const el = render('FRWD');
    expect(el.textContent).toContain('FRWD');
    expect(el.querySelector('svg')).not.toBeNull();
  });

  it('shows a dash for no position', () => {
    const el = render(null);
    expect(el.textContent).toContain('—');
    expect(el.querySelector('svg')).toBeNull();
  });
});
