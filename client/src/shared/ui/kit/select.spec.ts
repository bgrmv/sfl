import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SelectComponent } from './select';
import type { SelectOption } from './select-options';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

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

  it('says why there is nobody to offer at all (S10.213)', () => {
    const { input, el, fixture } = setup();
    fixture.componentRef.setInput('options', []);
    fixture.componentRef.setInput('emptyText', 'Everyone is placed.');
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(el.querySelector('.empty')!.textContent).toContain(
      'Everyone is placed.',
    );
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

  it('has no "Clear" when a value is always needed (S10.85)', () => {
    const { el, fixture } = setup('1');
    fixture.componentRef.setInput('clearable', false);
    fixture.detectChanges();
    expect(el.querySelector('button.clear')).toBeNull();
  });

  it('the numbers stand in the line of the name, a disabled option has the reason instead', () => {
    const { fixture, input, opts } = setup();
    const stats = [{ icon: 'goal', value: '4', label: 'Goals' }];
    fixture.componentRef.setInput('options', [
      { id: '1', label: 'Alex', stats },
      { id: '2', label: 'Boris', stats, disabled: 'In the other team' },
    ]);
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    const [alex, boris] = opts();
    const chips = alex.querySelector('sfl-stat-chips')!;
    expect(chips.parentElement).toBe(alex);
    expect(chips.classList).toContain('compact');
    expect(chips.querySelector('[title="Goals"]')?.textContent).toContain('4');
    expect(boris.querySelector('sfl-stat-chips')).toBeNull();
    expect(boris.textContent).toContain('In the other team');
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

const FILTERS = [
  { key: 'active', label: 'Active' },
  { key: 'captain', label: 'Recent captain' },
];
const TRAITS: SelectOption[] = [
  { id: '1', label: 'Zed', traits: ['active', 'captain'] },
  { id: '2', label: 'Alex', traits: ['active'] },
  { id: '3', label: 'Boris' },
];

/** In the document, so that the focus is real. */
function setupWith(inputs: Record<string, unknown>) {
  const s = setup();
  document.body.append(s.el);
  for (const [k, v] of Object.entries(inputs))
    s.fixture.componentRef.setInput(k, v);
  s.fixture.detectChanges();
  const open = () => {
    s.input().focus();
    s.fixture.detectChanges();
  };
  const press = (name: string) => {
    [...s.el.querySelectorAll('button')]
      .find(
        b => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === name,
      )!
      .click();
    s.fixture.detectChanges();
  };
  const labels = () =>
    s.opts().map(x => x.querySelector('.label')!.textContent!.trim());
  const isOpen = () => s.input().getAttribute('aria-expanded') === 'true';
  return { ...s, open, press, labels, isOpen };
}

describe('sfl-select, several values (S10.83)', () => {
  it('adds and takes off options, the list stays open', () => {
    const s = setupWith({ multiple: true });
    s.open();
    expect(
      s.el
        .querySelector('[role="listbox"]')!
        .getAttribute('aria-multiselectable'),
    ).toBe('true');
    s.opts()[0].click();
    s.fixture.detectChanges();
    s.opts()[1].click();
    s.fixture.detectChanges();
    expect(s.fixture.componentInstance.values()).toEqual(['2', '1']);
    expect(s.isOpen()).toBe(true);
    expect(s.opts().map(o => o.getAttribute('aria-selected'))).toEqual([
      'true',
      'true',
      'false',
      'false',
    ]);
    s.opts()[0].click();
    s.fixture.detectChanges();
    expect(s.fixture.componentInstance.values()).toEqual(['1']);
  });

  it('empties the search after a pick and keeps the cursor on the option', () => {
    const s = setupWith({ multiple: true });
    s.open();
    s.type('bor');
    s.key('Enter');
    expect(s.fixture.componentInstance.values()).toEqual(['3']);
    expect(s.input().value).toBe('');
    expect(s.opts()).toHaveLength(4);
    expect(s.el.querySelector('.opt.active')!.textContent).toContain('Boris');
  });

  it('empties the field also when Enter comes before the next render', () => {
    const s = setupWith({ multiple: true });
    s.open();
    s.input().value = 'bor';
    s.input().dispatchEvent(new Event('input'));
    s.key('Enter');
    expect(s.fixture.componentInstance.values()).toEqual(['3']);
    expect(s.input().value).toBe('');
  });

  it('lists the chosen ones under the field; each is taken off by its button', () => {
    const s = setupWith({ multiple: true, values: ['3', '1'] });
    expect(s.input().placeholder).toBe('2 chosen');
    s.press('Remove Boris');
    expect(s.fixture.componentInstance.values()).toEqual(['1']);
    // The button is gone: the focus goes to the field and the list stays closed
    expect(document.activeElement).toBe(s.input());
    expect(s.isOpen()).toBe(false);
    s.press('Clear Captain · BMW');
    expect(s.fixture.componentInstance.values()).toEqual([]);
  });
});

describe('sfl-select, filter chips (S10.83)', () => {
  it('narrows the list by "is" and by "is not"; the chips hold together', () => {
    const s = setupWith({ options: TRAITS, filters: FILTERS });
    s.open();
    expect(s.labels()).toEqual(['Alex', 'Boris', 'Zed']);
    s.press('Active');
    expect(s.labels()).toEqual(['Alex', 'Zed']);
    s.press('Recent captain: is, press to switch');
    expect(s.labels()).toEqual(['Alex']);
    s.press('Active');
    expect(s.labels()).toEqual(['Alex', 'Boris']);
  });

  it('keeps the filter when the list is closed and opened again', () => {
    const s = setupWith({ options: TRAITS, filters: FILTERS });
    s.open();
    s.press('Active: is, press to switch');
    expect(s.labels()).toEqual(['Boris']);
    s.key('Escape');
    expect(s.isOpen()).toBe(false);
    s.key('ArrowDown');
    expect(s.labels()).toEqual(['Boris']);
    s.key('Enter');
    expect(s.fixture.componentInstance.value()).toBe('3');
  });

  it('shows the chosen label even when the filter hides the option', () => {
    const s = setupWith({
      options: TRAITS,
      filters: FILTERS,
      value: '3',
      filterState: { active: { on: true, op: 'is' } },
    });
    expect(s.input().value).toBe('Boris');
  });

  it('is reached with Tab; Escape there closes the list and gives the focus back', () => {
    const s = setupWith({ options: TRAITS, filters: FILTERS });
    s.open();
    s.key('Tab');
    expect(s.isOpen()).toBe(true);
    const chip = s.el.querySelector<HTMLElement>('sfl-filter-chips button')!;
    chip.focus();
    s.fixture.detectChanges();
    expect(s.isOpen()).toBe(true);
    chip.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    s.fixture.detectChanges();
    expect(s.isOpen()).toBe(false);
    expect(document.activeElement).toBe(s.input());
  });

  it('closes when the focus leaves the select', () => {
    const s = setupWith({ options: TRAITS, filters: FILTERS });
    const other = document.createElement('button');
    document.body.append(other);
    s.open();
    other.focus();
    s.fixture.detectChanges();
    expect(s.isOpen()).toBe(false);
    other.remove();
  });
});

describe('sfl-select, ARIA (S10.83)', () => {
  it('has groups with a name inside the listbox and nothing else', () => {
    const s = setupWith({});
    s.open();
    const list = s.el.querySelector('[role="listbox"]')!;
    const groups = [...list.children];
    expect(groups.map(g => g.getAttribute('role'))).toEqual(['group', 'group']);
    expect(
      groups.map(g =>
        s.el
          .querySelector('#' + g.getAttribute('aria-labelledby'))!
          .textContent!.trim(),
      ),
    ).toEqual(['Recent', 'Others']);
  });

  it('tells how many options are left', () => {
    const s = setupWith({});
    const status = () =>
      s.el.querySelector('[role="status"]')?.textContent?.trim();
    expect(status()).toBe('');
    s.open();
    expect(status()).toBe('4 options');
    s.type('bor');
    expect(status()).toBe('1 option');
    s.type('qqq');
    expect(status()).toContain('Nothing matches');
  });

  it('opens on the chosen option', () => {
    const s = setupWith({ value: '3' });
    s.open();
    expect(s.el.querySelector('.opt.active')!.textContent).toContain('Boris');
    expect(s.input().getAttribute('aria-activedescendant')).toBe(
      s.el.querySelector('.opt.active')!.id,
    );
  });

  it('an Escape that closes the list does not reach the dialog around it', () => {
    const s = setupWith({});
    let heard = 0;
    const listen = () => heard++;
    document.addEventListener('keydown', listen);
    s.open();
    s.key('Escape');
    expect(heard).toBe(0);
    s.key('Escape');
    expect(heard).toBe(1);
    document.removeEventListener('keydown', listen);
  });

  it('Tab does not stop on the scrolling list: it closes, and the focus would be lost (S11.11)', () => {
    const { input, el, fixture } = setup();
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(el.querySelector('[role="listbox"]')!.getAttribute('tabindex')).toBe(
      '-1',
    );
  });
});

describe('sfl-select in Russian (S10.211)', () => {
  beforeEach(async () => {
    showLanguage('ru');
    await loadTexts('ru');
  });
  afterEach(() => showLanguage('en'));

  it('counts the options with the right form of the word', () => {
    const { el, input, fixture, type } = setup();
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    const status = () => el.querySelector('[role="status"]')?.textContent;
    expect(status()).toContain('4 варианта');
    type('xyz');
    expect(status()).toContain('Ничего не найдено. Очистите поиск.');
  });
});
