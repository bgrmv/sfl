import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PositionTileComponent } from './position-tile';

function render(
  role: string | null,
  detail: string | null = null,
  team: string | null = null,
) {
  const fixture = TestBed.createComponent(PositionTileComponent);
  fixture.componentRef.setInput('role', role);
  fixture.componentRef.setInput('detail', detail);
  fixture.componentRef.setInput('team', team);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const cells = [...el.querySelectorAll<HTMLElement>('.cell')];
  return { el, cells, text: cells.map(c => c.textContent!.trim()) };
}

describe('sfl-position-tile (S10.113)', () => {
  it('is the code itself: the letter of the role and the letter of the direction', () => {
    const t = render('DEF', 'SEA');
    expect(t.text).toEqual(['D', 'S']);
    expect(t.el.textContent).toBe('DS');
    expect(t.el.dataset['code']).toBe('DS');
    expect(render('MID', 'HOLD').text).toEqual(['M', 'H']);
    expect(render('FWD', 'CENTER').text).toEqual(['F', 'C']);
  });

  it('colours only the cell of the direction, by the side of the pitch', () => {
    const sea = render('DEF', 'SEA');
    expect(sea.el.dataset['side']).toBe('sea');
    expect(sea.cells[1].style.getPropertyValue('--side')).toBe(
      'var(--sfl-side-sea)',
    );
    expect(sea.cells[0].style.getPropertyValue('--side')).toBe('');
    expect(render('MID', 'ATTACK').el.dataset['side']).toBe('center');
    expect(render('FWD', 'DUNE').el.dataset['side']).toBe('dune');
  });

  it('shows a role without a direction as one cell with its code', () => {
    expect(render('GK').text).toEqual(['GK']);
    expect(render('DEF').text).toEqual(['DEF']);
    expect(render('DEF', 'HOLD').text).toEqual(['DEF']);
    expect(render('FRWD').text).toEqual(['FRWD']);
  });

  it('shows nothing without a role', () => {
    expect(render(null).cells).toEqual([]);
  });

  it('carries the team as a stripe on the left', () => {
    const t = render('MID', 'CENTER', 'var(--sfl-team-red)');
    expect(t.el.classList).toContain('team');
    expect(t.el.style.getPropertyValue('--team')).toBe('var(--sfl-team-red)');
    expect(render('MID', 'CENTER').el.classList).not.toContain('team');
  });

  it('is hidden from screen readers: the name stands next to it', () => {
    expect(render('DEF', 'SEA').el.getAttribute('aria-hidden')).toBe('true');
  });
});
