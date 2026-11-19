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
  const listbox = () => el.querySelector('[role="listbox"]');
  const options = () => [
    ...el.querySelectorAll<HTMLElement>('[role="option"]'),
  ];
  return { fixture, el, button, key, listbox, options };
}

describe('sfl-position-select (S10.28)', () => {
  it('lists the four positions of the league with an icon, a code and a name', () => {
    expect(POSITIONS.map(p => p.code)).toEqual(['GK', 'DEF', 'MID', 'FRWD']);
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
    expect(button().querySelector('svg')).not.toBeNull();
  });

  it('is a listbox button for screen readers', () => {
    const { button, listbox } = setup();
    expect(button().getAttribute('aria-haspopup')).toBe('listbox');
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(button().getAttribute('aria-label')).toContain('Position of Max');
    expect(listbox()).toBeNull();
  });

  it('opens with Enter or ArrowDown, moves with arrows, picks with Enter', () => {
    const { key, listbox, options, fixture, button } = setup();
    key('ArrowDown');
    expect(listbox()).not.toBeNull();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    key('ArrowDown');
    key('ArrowDown');
    key('Enter');
    expect(listbox()).toBeNull();
    expect(fixture.componentInstance.value()).toBe('DEF');
    expect(options()).toHaveLength(0);
  });

  it('closes with Escape without changing the value', () => {
    const { key, listbox, fixture } = setup('GK');
    key('Enter');
    key('ArrowDown');
    key('Escape');
    expect(listbox()).toBeNull();
    expect(fixture.componentInstance.value()).toBe('GK');
  });

  it('picks with the mouse and can clear the value', () => {
    const { button, options, fixture } = setup('GK');
    button().click();
    fixture.detectChanges();
    options()[3].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('MID');
    button().click();
    fixture.detectChanges();
    options()[0].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('');
  });

  it('marks the error on the button: red border and text', () => {
    const { button, el } = setup('', true);
    expect(button().getAttribute('aria-invalid')).toBe('true');
    expect(el.textContent).toContain('No position');
  });

  it('has a row of large buttons for a phone, one per position', () => {
    const { el, fixture } = setup('FRWD');
    const radios = [...el.querySelectorAll<HTMLElement>('[role="radio"]')];
    expect(radios).toHaveLength(4);
    expect(radios[3].getAttribute('aria-checked')).toBe('true');
    radios[0].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('GK');
  });

  it('closes when the user clicks outside', () => {
    const { button, listbox, fixture } = setup();
    button().click();
    fixture.detectChanges();
    expect(listbox()).not.toBeNull();
    document.body.click();
    fixture.detectChanges();
    expect(listbox()).toBeNull();
  });

  it('links the list and the error to the control', () => {
    const { button, el, fixture } = setup('', true);
    expect(button().getAttribute('role')).toBe('combobox');
    expect(el.querySelector('.err')!.id).toBe(
      button().getAttribute('aria-describedby'),
    );
    button().click();
    fixture.detectChanges();
    expect(el.querySelector('[role="listbox"]')!.id).toBe(
      button().getAttribute('aria-controls'),
    );
  });
});
