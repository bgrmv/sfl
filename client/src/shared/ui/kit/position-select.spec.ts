import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POSITIONS, PositionSelectComponent } from './position-select';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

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
  it('lists the four positions of the league with an icon and a code', () => {
    expect(POSITIONS.map(p => p.code)).toEqual(['GK', 'DEF', 'MID', 'FWD']);
    for (const p of POSITIONS) expect(p.icon).toMatch(/^pos-/);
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

  describe('several positions, for a filter (S10.84)', () => {
    function many(
      values: string[] = [],
      counts?: Readonly<Record<string, number>>,
    ) {
      const s = setup();
      s.fixture.componentRef.setInput('multiple', true);
      s.fixture.componentRef.setInput('placeholder', 'All positions');
      s.fixture.componentRef.setInput('values', values);
      if (counts) s.fixture.componentRef.setInput('counts', counts);
      s.fixture.detectChanges();
      const click = (code: string) => {
        s.cell(code).click();
        s.fixture.detectChanges();
      };
      return {
        ...s,
        click,
        values: () => s.fixture.componentInstance.values(),
      };
    }
    const tiles = (el: Element) =>
      [...el.querySelectorAll('sfl-position-tile')].map(t =>
        t.getAttribute('data-code'),
      );

    it('stays open and adds roles, directions and "no position"; a second press takes one away', () => {
      const m = many();
      m.open();
      expect(m.grid()!.getAttribute('aria-multiselectable')).toBe('true');
      m.click('GK:');
      m.click('DEF:SEA');
      m.click('');
      expect(m.grid()).not.toBeNull();
      expect(m.values()).toEqual(['GK', 'DS', 'None']);
      expect(m.cell('DEF:SEA').getAttribute('aria-selected')).toBe('true');
      expect(m.cell('DEF:').getAttribute('aria-selected')).toBe('false');
      m.click('GK:');
      expect(m.values()).toEqual(['DS', 'None']);
    });

    it('a role takes the place of its directions, a direction the place of its role', () => {
      const m = many(['DS', 'DD', 'MC']);
      m.open();
      m.click('DEF:');
      expect(m.values()).toEqual(['MC', 'DEF']);
      m.click('DEF:CENTER');
      expect(m.values()).toEqual(['MC', 'DC']);
    });

    it('the button shows the tiles and names of the chosen, the placeholder without any', () => {
      const m = many(['GK', 'DS', 'None']);
      expect(tiles(m.button())).toEqual(['GK', 'DS']);
      expect(m.button().textContent).toContain('None');
      expect(m.button().getAttribute('aria-label')).toBe(
        'Position of Max: Goalkeeper, Sea defender, No position',
      );
      expect(many().button().textContent).toContain('All positions');
    });

    it('the keyboard picks several without closing, Escape closes', () => {
      const m = many();
      m.key('ArrowDown');
      m.key('ArrowDown');
      m.key('Enter');
      m.key('ArrowRight');
      m.key(' ');
      expect(m.grid()).not.toBeNull();
      expect(m.values()).toEqual(['GK', 'DC']);
      m.key('Escape');
      expect(m.grid()).toBeNull();
      expect(m.values()).toEqual(['GK', 'DC']);
    });

    it('tells how many players each choice has; a choice nobody has cannot be added, only removed', () => {
      const m = many(['FWD'], { GK: 1, DEF: 4, DS: 2 });
      m.open();
      expect(m.cell('DEF:SEA').getAttribute('aria-label')).toBe(
        'Sea defender, 2 players',
      );
      expect(m.cell('GK:').getAttribute('aria-label')).toBe(
        'Goalkeeper, 1 player',
      );
      expect(m.cell('MID:').getAttribute('aria-disabled')).toBe('true');
      m.click('MID:');
      expect(m.values()).toEqual(['FWD']);
      expect(m.cell('FWD:').getAttribute('aria-disabled')).toBeNull();
      m.click('FWD:');
      expect(m.values()).toEqual([]);
    });

    it('on a phone the roles are checkboxes with "None", the directions of every chosen role below', () => {
      const m = many(['DS', 'MID']);
      const big = () => [
        ...m.el.querySelectorAll<HTMLButtonElement>('.row .big'),
      ];
      expect(m.el.querySelector('.row')!.getAttribute('role')).toBe('group');
      expect(big().map(b => b.getAttribute('role'))).toEqual(
        Array(5).fill('checkbox'),
      );
      expect(big().map(b => b.getAttribute('aria-checked'))).toEqual([
        'false',
        'mixed',
        'true',
        'false',
        'false',
      ]);
      const chips = () => [
        ...m.el.querySelectorAll<HTMLButtonElement>('.details .chip'),
      ];
      expect(tiles(m.el.querySelector('.details')!)).toEqual([
        'DS',
        'DC',
        'DD',
        'MS',
        'MH',
        'MC',
        'MA',
        'MD',
      ]);
      chips()[1].click();
      m.fixture.detectChanges();
      expect(m.values()).toEqual(['DS', 'MID', 'DC']);
      big()[4].click();
      m.fixture.detectChanges();
      expect(m.values()).toEqual(['DS', 'MID', 'DC', 'None']);
    });
  });
});

describe('sfl-position-select in Russian (S10.211)', () => {
  beforeEach(async () => {
    showLanguage('ru');
    await loadTexts('ru');
  });
  afterEach(() => showLanguage('en'));

  it('names the positions, the directions and the lack of a choice', () => {
    const { button, open } = setup('DEF');
    expect(button().textContent).toContain('Защитник');
    open();
    expect(
      document
        .querySelector('[data-code="DEF:SEA"]')
        ?.getAttribute('aria-label'),
    ).toBe('Морской защитник');
    expect(setup().button().getAttribute('aria-label')).toBe(
      'Position of Max: не выбрана',
    );
  });
});
