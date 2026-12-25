import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DateInputComponent } from './date-input';

@Component({
  imports: [DateInputComponent, ReactiveFormsModule],
  template: `
    <sfl-date-input
      inputId="born"
      label="Date of birth"
      [formControl]="control"
    />
    <sfl-date-input
      inputId="game"
      label="Date of the game"
      [value]="day()"
      (committed)="sent.push($event)"
    />
    <button type="button">Other</button>
  `,
})
class HostComponent {
  readonly control = new FormControl('1991-03-02', { nonNullable: true });
  readonly day = signal('2015-12-12');
  readonly sent: string[] = [];
}

function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const field = (id: string) =>
    el.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
  const type = (id: string, value: string) => {
    const f = field(id);
    f.value = value;
    f.dispatchEvent(new Event(f.tagName === 'SELECT' ? 'change' : 'input'));
    fixture.detectChanges();
  };
  return { fixture, el, field, type, host: fixture.componentInstance };
}

describe('sfl-date-input (S10.175)', () => {
  it('shows the day in digits, the month in words and the year in digits', () => {
    const { field } = setup();
    const month = field('born-month') as HTMLSelectElement;

    expect(field('born').value).toBe('2');
    expect(month.selectedOptions[0].textContent?.trim()).toBe('March');
    expect(field('born-year').value).toBe('1991');
  });

  it('the group and each part have a name', () => {
    const { el, field } = setup();

    expect(el.querySelector('[role=group]')?.getAttribute('aria-label')).toBe(
      'Date of birth',
    );
    expect(field('born').getAttribute('aria-label')).toBe('Day');
    expect(field('born-month').getAttribute('aria-label')).toBe('Month');
    expect(field('born-year').getAttribute('aria-label')).toBe('Year');
  });

  it('gives YYYY-MM-DD; all parts empty is no date, a part missing is not a date', () => {
    const { host, type } = setup();

    type('born', '15');
    type('born-month', '12');
    expect(host.control.value).toBe('1991-12-15');

    type('born-year', '');
    expect(host.control.value).toBe('-12-15');

    type('born', '');
    type('born-month', '');
    expect(host.control.value).toBe('');
  });

  it('follows a value set from outside', () => {
    const { fixture, host, field } = setup();

    host.control.setValue('2001-10-09');
    fixture.detectChanges();
    expect(field('born').value).toBe('9');
    expect(field('born-month').value).toBe('10');

    host.control.setValue('');
    fixture.detectChanges();
    expect(field('born').value).toBe('');
    expect(field('born-month').value).toBe('');
  });

  it('is touched and committed when the focus leaves the group, not between its parts', () => {
    const { el, host, field, type } = setup();
    const leave = (id: string, to: Element | null) =>
      field(id).dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: to }),
      );

    leave('born', field('born-year'));
    expect(host.control.touched).toBe(false);
    leave('born-year', el.querySelector('button'));
    expect(host.control.touched).toBe(true);

    type('game', '19');
    leave('game', field('game-month'));
    expect(host.sent).toEqual([]);
    leave('game-month', el.querySelector('button'));
    expect(host.sent).toEqual(['2015-12-19']);
    // Nothing new since then
    leave('game-year', null);
    expect(host.sent).toEqual(['2015-12-19']);
  });

  it('a disabled control disables every part', () => {
    const { fixture, host, field } = setup();

    host.control.disable();
    fixture.detectChanges();
    for (const id of ['born', 'born-month', 'born-year'])
      expect(field(id).disabled).toBe(true);
  });
});
