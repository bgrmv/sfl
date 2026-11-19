import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SelectComponent } from './select';
import type { SelectOption } from './select-options';

const OPTIONS: SelectOption[] = [
  { id: '1', label: 'Zed', group: 'Recent', meta: '10/5/6' },
  { id: '2', label: 'Alex', group: 'Recent' },
  { id: '3', label: 'Boris', group: 'Others' },
  {
    id: '4',
    label: 'Anna',
    group: 'Others',
    disabled: 'Captain of the other team',
  },
];

function setup(value: string | null = null) {
  const fixture = TestBed.createComponent(SelectComponent);
  fixture.componentRef.setInput('options', OPTIONS);
  fixture.componentRef.setInput('value', value);
  fixture.componentRef.setInput('label', 'Captain · BMW');
  fixture.componentRef.setInput('placeholder', 'Choose a captain');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const input = () =>
    el.querySelector<HTMLInputElement>('input[role="combobox"]')!;
  const type = (text: string) => {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const key = (k: string) => {
    input().dispatchEvent(
      new KeyboardEvent('keydown', { key: k, bubbles: true }),
    );
    fixture.detectChanges();
  };
  const opts = () => [...el.querySelectorAll<HTMLElement>('[role="option"]')];
  return { fixture, el, input, type, key, opts };
}

describe('sfl-select (S10.83)', () => {
  it('is a combobox with a list that opens on focus', () => {
    const { input, opts, fixture } = setup();
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(opts()).toHaveLength(0);
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(opts()).toHaveLength(4);
    expect(input().getAttribute('aria-controls')).toBe(
      fixture.nativeElement.querySelector('[role="listbox"]').id,
    );
  });

  it('shows group titles and options alphabetically inside a group', () => {
    const { input, el, opts, fixture } = setup();
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(
      [...el.querySelectorAll('.group')].map(g => g.textContent!.trim()),
    ).toEqual(['Recent', 'Others']);
    expect(
      opts().map(x => x.querySelector('.label')!.textContent!.trim()),
    ).toEqual(['Alex', 'Zed', 'Anna', 'Boris']);
  });

  it('filters by the typed text and says so when nothing matches', () => {
    const { type, opts, el, input, fixture } = setup();
    input().dispatchEvent(new Event('focus'));
    type('bor');
    expect(opts()).toHaveLength(1);
    type('qqq');
    expect(opts()).toHaveLength(0);
    expect(el.textContent).toContain('Nothing matches');
    fixture.detectChanges();
  });

  it('moves with arrows over enabled options and picks with Enter', () => {
    const { input, key, fixture } = setup();
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    key('ArrowDown'); // Zed
    key('ArrowDown'); // Boris, the disabled Anna is skipped
    key('Enter');
    expect(fixture.componentInstance.value()).toBe('3');
    expect(input().getAttribute('aria-expanded')).toBe('false');
  });

  it('does not pick a disabled option and shows its reason', () => {
    const { input, opts, el, fixture } = setup();
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    const anna = opts().find(x => x.textContent!.includes('Anna'))!;
    expect(anna.getAttribute('aria-disabled')).toBe('true');
    expect(anna.textContent).toContain('Captain of the other team');
    anna.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBeNull();
    expect(el.querySelector('[role="listbox"]')).not.toBeNull();
  });

  it('picks with the mouse, shows the chosen label and closes with Escape without a change', () => {
    const { input, opts, key, fixture } = setup();
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    opts()[0].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe('2');
    expect(input().value).toBe('Alex');
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    key('Escape');
    expect(fixture.componentInstance.value()).toBe('2');
    expect(input().value).toBe('Alex');
  });

  it('can be cleared', () => {
    const { el, fixture } = setup('1');
    el.querySelector<HTMLButtonElement>('button.clear')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBeNull();
  });

  it('shows the error on the field', () => {
    const { fixture, input, el } = setup();
    fixture.componentRef.setInput('error', 'Choose a captain');
    fixture.detectChanges();
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('.err')!.id).toBe(
      input().getAttribute('aria-describedby'),
    );
  });
});
