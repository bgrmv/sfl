import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { SeasonRibbonComponent, type RibbonCell } from './ribbon';

const cell = (number: number, state: RibbonCell['state']): RibbonCell => ({
  number,
  date: `${number} Nov`,
  state,
  score: state === 'played' ? '3:1' : null,
  mark: state === 'played' ? 'BMW' : '',
  link: null,
});

@Component({
  imports: [SeasonRibbonComponent],
  template: `
    <sfl-season-ribbon
      [cells]="cells"
      [selectable]="true"
      [selected]="picked()"
      (picked)="picked.set($event)"
    />
  `,
})
class HostComponent {
  cells = [
    { ...cell(1, 'played'), mark: 'Gromov', winner: 'Team Gromov' },
    cell(2, 'confirm'),
    cell(3, 'new'),
    cell(4, 'skipped'),
    cell(5, 'future'),
  ];
  picked = signal<number | null>(null);
}

describe('sfl-season-ribbon', () => {
  const setup = () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, host: fixture.componentInstance };
  };

  it('a selectable ribbon has a button per Saturday that picks it', () => {
    const { fixture, el, host } = setup();
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('button.cell')];
    expect(buttons).toHaveLength(5);

    buttons[1].click();
    fixture.detectChanges();
    expect(host.picked()).toBe(2);
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('says each state in words: waiting for a confirmation and being filled too', () => {
    const { el } = setup();
    const labels = [...el.querySelectorAll('.cell')].map(c =>
      c.getAttribute('aria-label'),
    );
    // The narrow cell shows the captain, the label says the team (S10.97)
    expect(labels[0]).toContain('3:1, Team Gromov won');
    expect(el.querySelector('.cell')!.textContent).toContain('Gromov');
    expect(labels[1]).toContain('waits for your confirmation');
    expect(labels[2]).toContain('not finished');
    expect(el.querySelector('.cell.confirm')).not.toBeNull();
    expect(el.querySelector('.cell.new')).not.toBeNull();
  });

  it('the legend lists only the states of the season', () => {
    const legend = setup().el.querySelector('.legend')!.textContent!;
    expect(legend).toContain('Your turn');
    expect(legend).toContain('To finish');
    expect(legend).not.toContain('Next game');
    expect(legend).not.toContain('No record');
  });

  it('the legend is above the strip and shows each state as a small cell of the same look', () => {
    const { el } = setup();
    const legend = el.querySelector('.legend')!;
    expect(
      legend.compareDocumentPosition(el.querySelector('ol')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const confirm = [...legend.querySelectorAll('li')].find(li =>
      li.textContent?.includes('Your turn'),
    )!;
    expect(confirm.querySelector('.sw.confirm')).not.toBeNull();
    expect(legend.querySelector('.sw.new')).not.toBeNull();
    // The swatch is decoration: the words next to it say the state
    expect(confirm.querySelector('.sw')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
  });

  it('shows a state by an icon, not by a word, and keeps the words for the screen reader', () => {
    const { el } = setup();
    const cell = el.querySelector('.cell.confirm')!;
    expect(cell.querySelector('svg.ico')).not.toBeNull();
    expect(cell.textContent).not.toContain('your turn');
    expect(cell.getAttribute('aria-label')).toContain('your confirmation');
    expect(el.querySelector('.legend .sw.confirm svg')).not.toBeNull();
    expect(el.querySelector('.cell.played svg')).toBeNull();
  });

  it('the months come right under the title of the page: h2, no skipped level (S11.15)', () => {
    const { el } = setup();
    expect(el.querySelector('.month h2')).not.toBeNull();
    expect(el.querySelector('h3')).toBeNull();
  });
});
