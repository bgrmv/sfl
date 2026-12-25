import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { POSITIONS, PositionSelectComponent } from './position-select';

function setup(value = '', invalid = false) {
  const fixture = TestBed.createComponent(PositionSelectComponent);
  fixture.componentRef.setInput('value', value);
  fixture.componentRef.setInput('invalid', invalid);
  fixture.componentRef.setInput('label', 'Position of Max');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = () => el.querySelector<HTMLButtonElement>('button.trigger')!;
  const key = (k: string) => {
    button().dispatchEvent(
      new KeyboardEvent('keydown', { key: k, bubbles: true }),
    );
    fixture.detectChanges();
  };
  // The popup lives in an overlay: in the popover next to the button, or under body without it
  const grid = () => document.querySelector<HTMLElement>('[role="grid"]');
  const cells = () => [
    ...document.querySelectorAll<HTMLElement>('[role="gridcell"]'),
  ];
  const cell = (code: string) =>
    document.querySelector<HTMLElement>(
      `[role="gridcell"][data-code="${code}"]`,
    )!;
  const open = () => {
    button().click();
    fixture.detectChanges();
  };
  return { fixture, el, button, key, grid, cells, cell, open };
}

describe('sfl-position-select (S10.28)', () => {
  it('lists the four positions of the league with an icon, a code and a name', () => {
    expect(POSITIONS.map(p => p.code)).toEqual(['GK', 'DEF', 'MID', 'FWD']);
    for (const p of POSITIONS) {
      expect(p.icon).toMatch(/^pos-/);
      expect(p.name.length).toBeGreaterThan(2);
    }
  });

  it('shows a placeholder when empty and the icon, code and name when set', () => {
    expect(setup().button().textContent).toContain('—');
    const { button } = setup('DEF');
    expect(button().textContent).toContain('DEF');
    expect(button().textContent).toContain('Defender');
    expect(button().querySelector('sfl-position-tile')).not.toBeNull();
  });

  it('shows the placeholder it is given when empty (S10.30)', () => {
    const { fixture, button } = setup();
    fixture.componentRef.setInput('placeholder', 'No position');
    fixture.detectChanges();
    expect(button().textContent).toContain('No position');
    expect(button().getAttribute('aria-label')).toBe(
      'Position of Max: No position',
    );
  });

  it('is a combobox with a grid popup for screen readers (S10.129)', () => {
    const { button, grid } = setup();
    expect(button().getAttribute('aria-haspopup')).toBe('grid');
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(button().getAttribute('aria-label')).toContain('Position of Max');
    expect(grid()).toBeNull();
  });

  it('opens with Enter or ArrowDown, moves over the pitch with arrows, picks with Enter', () => {
    const { key, grid, cells, fixture, button } = setup();
    key('ArrowDown');
    expect(grid()).not.toBeNull();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    key('ArrowDown');
    expect(button().getAttribute('aria-activedescendant')).toBe(
      cells().find(c => c.dataset['code'] === 'GK:')!.id,
    );
    key('ArrowRight');
    key('ArrowUp');
    key('Enter');
    expect(grid()).toBeNull();
    expect(fixture.componentInstance.value()).toBe('DEF');
    expect(fixture.componentInstance.detail()).toBe('DUNE');
    expect(cells()).toHaveLength(0);
  });

  it('closes with Escape without changing the value', () => {
    const { key, grid, fixture } = setup('GK');
    key('Enter');
    key('ArrowRight');
    key('Escape');
    expect(grid()).toBeNull();
    expect(fixture.componentInstance.value()).toBe('GK');
  });

  it('picks with the mouse and can clear the value', () => {
    const { cell, open, fixture } = setup('GK');
    open();
    cell('MID:').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('MID');
    open();
    cell('').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('');
  });

  it('marks the error on the button: red border and text', () => {
    const { button, el } = setup('', true);
    expect(button().getAttribute('aria-invalid')).toBe('true');
    expect(button().classList).toContain('bad');
    const error = el.querySelector(
      `#${button().getAttribute('aria-describedby')}`,
    )!;
    expect(error.textContent?.trim()).toBe('Choose a position');
    // A table shows many of them at once: described by the control, not announced one by one
    expect(error.getAttribute('role')).toBeNull();
  });

  it('marks the error on the large buttons of a phone too', () => {
    const { el } = setup('', true);
    expect(el.querySelector('.row')!.classList).toContain('bad');
    expect(setup('GK').el.querySelector('.row')!.classList).not.toContain(
      'bad',
    );
  });

  it('has a row of large buttons for a phone, one per position', () => {
    const { el, fixture } = setup('FWD');
    const radios = [...el.querySelectorAll<HTMLElement>('.big[role="radio"]')];
    expect(radios).toHaveLength(4);
    expect(radios[3].getAttribute('aria-checked')).toBe('true');
    radios[0].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('GK');
  });

  it('closes when the user clicks outside, not on a click inside the pitch', () => {
    const { grid, open, fixture } = setup();
    open();
    grid()!.click();
    fixture.detectChanges();
    expect(grid()).not.toBeNull();
    document.body.click();
    fixture.detectChanges();
    expect(grid()).toBeNull();
  });

  it('links the list and the error to the control', () => {
    const { button, el, fixture } = setup('', true);
    expect(button().getAttribute('role')).toBe('combobox');
    expect(el.querySelector('.err')!.id).toBe(
      button().getAttribute('aria-describedby'),
    );
    button().click();
    fixture.detectChanges();
    expect(document.querySelector('[role="grid"]')!.id).toBe(
      button().getAttribute('aria-controls'),
    );
  });

  describe('the beach pitch (S10.129)', () => {
    it('lays the directions out by side: dune, centre, sea rows, roles alone above', () => {
      const { open } = setup();
      open();
      const rows = [
        ...document.querySelectorAll<HTMLElement>('[role="grid"] [role="row"]'),
      ].map(r =>
        [...r.querySelectorAll<HTMLElement>('[role="gridcell"]')].map(
          c => c.dataset['code'],
        ),
      );
      expect(rows).toEqual([
        ['', 'DEF:', 'MID:', 'FWD:'],
        ['GK:', 'DEF:DUNE', 'MID:DUNE', 'FWD:DUNE'],
        ['DEF:CENTER', 'MID:HOLD', 'MID:CENTER', 'MID:ATTACK', 'FWD:CENTER'],
        ['DEF:SEA', 'MID:SEA', 'FWD:SEA'],
      ]);
      expect(
        document.querySelector('[role="grid"] sfl-beach-pitch'),
      ).not.toBeNull();
      // Dashed lines part every column (5, inside MID too) and the sides (2)
      expect(
        document.querySelectorAll('[role="grid"] .sector.v[data-sector]'),
      ).toHaveLength(5);
      expect(
        document.querySelectorAll('[role="grid"] .sector.h[data-sector]'),
      ).toHaveLength(2);
      expect(
        [...document.querySelectorAll<HTMLElement>('[role="grid"] .zone')].map(
          z => z.dataset['role'],
        ),
      ).toEqual(['DEF', 'MID', 'FWD']);
      expect(
        document
          .querySelector('[role="grid"] sfl-beach-pitch')!
          .getAttribute('data-sea'),
      ).toBe('bottom');
    });

    it('names every cell for a tooltip and a screen reader; the tile itself is hidden', () => {
      const { cell, open } = setup();
      open();
      const dd = cell('DEF:DUNE');
      expect(dd.getAttribute('title')).toBe('Dune defender');
      expect(dd.getAttribute('aria-label')).toBe('Dune defender');
      expect(dd.querySelector('sfl-position-tile')).not.toBeNull();
      expect(cell('DEF:').getAttribute('aria-label')).toBe('Defender');
      expect(cell('').getAttribute('aria-label')).toBe('No position');
    });

    it('marks the chosen cell and starts the cursor on it', () => {
      const { fixture, cell, open, button } = setup('MID');
      fixture.componentRef.setInput('detail', 'ATTACK');
      fixture.detectChanges();
      open();
      expect(cell('MID:ATTACK').getAttribute('aria-selected')).toBe('true');
      expect(cell('MID:').getAttribute('aria-selected')).toBe('false');
      expect(button().getAttribute('aria-activedescendant')).toBe(
        cell('MID:ATTACK').id,
      );
    });

    it('picks a direction of another role in one step', () => {
      const { button, cell, open, fixture } = setup('DEF');
      const picked: unknown[] = [];
      fixture.componentInstance.picked.subscribe(v => picked.push(v));
      open();
      cell('MID:CENTER').click();
      fixture.detectChanges();
      expect(fixture.componentInstance.value()).toBe('MID');
      expect(fixture.componentInstance.detail()).toBe('CENTER');
      expect(picked).toEqual([{ role: 'MID', detail: 'CENTER' }]);
      expect(button().textContent).toContain('MC');
      expect(button().getAttribute('title')).toBe('Central midfielder');
    });

    it('picks a role alone, which clears the direction', () => {
      const { cell, open, fixture } = setup('DEF');
      fixture.componentRef.setInput('detail', 'DUNE');
      open();
      cell('DEF:').click();
      fixture.detectChanges();
      expect(fixture.componentInstance.detail()).toBe('');
    });
  });

  describe('direction inside the role (S10.88)', () => {
    const chips = (el: HTMLElement) => [
      ...el.querySelectorAll<HTMLButtonElement>('.chip'),
    ];

    it('shows the directions of the chosen role with a name for a tooltip', () => {
      const { el } = setup('DEF');
      expect(
        chips(el).map(c => c.querySelector('.chip-code')!.textContent!.trim()),
      ).toEqual(['DS', 'DC', 'DD']);
      expect(chips(el)[2].getAttribute('title')).toBe('Dune defender');
      expect(chips(el)[2].getAttribute('aria-label')).toBe('Dune defender');
    });

    it('shows no directions for a goalkeeper or without a role', () => {
      expect(chips(setup('GK').el)).toEqual([]);
      expect(chips(setup('').el)).toEqual([]);
    });

    it('picks a direction and clears it by a second click', () => {
      const { el, fixture } = setup('DEF');
      chips(el)[2].click();
      fixture.detectChanges();
      expect(fixture.componentInstance.detail()).toBe('DUNE');
      expect(chips(el)[2].getAttribute('aria-checked')).toBe('true');
      chips(el)[2].click();
      expect(fixture.componentInstance.detail()).toBe('');
    });

    it('drops a direction that does not belong to the new role', () => {
      const { el, fixture, key } = setup('DEF');
      chips(el)[2].click();
      expect(fixture.componentInstance.detail()).toBe('DUNE');
      key('ArrowDown');
      key('Home');
      key('Enter');
      expect(fixture.componentInstance.value()).toBe('GK');
      expect(fixture.componentInstance.detail()).toBe('');
    });

    it('does not ask for a direction until it becomes mandatory (S27)', () => {
      const { el, fixture } = setup('DEF');
      expect(el.textContent).not.toContain('Choose a direction');
      fixture.componentRef.setInput('requireDetail', true);
      fixture.detectChanges();
      expect(el.textContent).toContain('Choose a direction');
      fixture.componentRef.setInput('detail', 'DUNE');
      fixture.detectChanges();
      expect(el.textContent).not.toContain('Choose a direction');
    });
  });
});
