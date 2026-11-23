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
    cell(1, 'played'),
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
    expect(labels[1]).toContain('waits for your confirmation');
    expect(labels[2]).toContain('being filled');
    expect(el.querySelector('.cell.confirm')).not.toBeNull();
    expect(el.querySelector('.cell.new')).not.toBeNull();
  });

  it('the legend lists only the states of the season', () => {
    const legend = setup().el.querySelector('.legend')!.textContent!;
    expect(legend).toContain('Running border: waits for your confirmation');
    expect(legend).toContain('Stripes: being filled');
    expect(legend).not.toContain('Accent: next game');
    expect(legend).not.toContain('Dim: no record');
  });
});
