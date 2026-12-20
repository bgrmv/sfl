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

describe('sfl-position-badge (S10.88, S10.113)', () => {
  it('shows the tile with the two-letter code and the full name', () => {
    const el = render('DEF', 'SEA');
    expect(el.textContent).toContain('DS');
    expect(el.querySelector('[title]')?.getAttribute('title')).toBe(
      'Sea defender',
    );
    expect(el.querySelector('.k-visually-hidden')?.textContent).toBe(
      'Sea defender',
    );
    expect(el.querySelector('sfl-position-tile')).not.toBeNull();
  });

  it('shows the role when there is no direction', () => {
    const el = render('FWD');
    expect(el.textContent).toContain('FWD');
    expect(el.querySelector('.k-visually-hidden')?.textContent).toBe('Forward');
  });

  it('ignores a direction that does not belong to the role', () => {
    const el = render('DEF', 'HOLD');
    expect(el.textContent).toContain('DEF');
    expect(el.querySelector('.k-visually-hidden')?.textContent).toBe(
      'Defender',
    );
  });

  it('shows an unknown code as it is instead of crashing (data before the migration)', () => {
    const el = render('FRWD');
    expect(el.textContent).toContain('FRWD');
  });

  it('shows a dash for no position', () => {
    const el = render(null);
    expect(el.textContent).toContain('—');
    expect(el.querySelector('sfl-position-tile')).toBeNull();
  });

  it('writes the name next to the tile when asked, nothing for no position when empty is blank', () => {
    const fixture = TestBed.createComponent(PositionBadgeComponent);
    fixture.componentRef.setInput('role', 'MID');
    fixture.componentRef.setInput('detail', 'HOLD');
    fixture.componentRef.setInput('named', true);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('.name')
        ?.textContent?.trim(),
    ).toBe('Holding midfielder');

    const none = TestBed.createComponent(PositionBadgeComponent);
    none.componentRef.setInput('empty', '');
    none.detectChanges();
    expect((none.nativeElement as HTMLElement).textContent!.trim()).toBe('');
  });
});
