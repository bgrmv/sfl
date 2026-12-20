import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { SymbolsPageComponent } from './symbols.page';

function render() {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(SymbolsPageComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const symbols = (el: HTMLElement, card: string) =>
  [...el.querySelectorAll(`[data-testid="${card}"] [data-symbol]`)].map(s =>
    s.getAttribute('data-symbol'),
  );

describe('SymbolsPageComponent', () => {
  it('names every symbol: positions, directions, metrics, events, people, marks', () => {
    const el = render();
    expect(symbols(el, 'symbols-roles')).toEqual(['GK', 'DEF', 'MID', 'FWD']);
    expect(symbols(el, 'symbols-details')).toHaveLength(11);
    expect(symbols(el, 'symbols-metrics')).toEqual([
      'W',
      'D',
      'L',
      'pm',
      'wl',
      'form',
    ]);
    expect(symbols(el, 'symbols-events')).toEqual(
      expect.arrayContaining([
        'goal',
        'goal-head',
        'penalty',
        'own-goal',
        'assist',
      ]),
    );
    expect(symbols(el, 'symbols-people')).toEqual(
      expect.arrayContaining(['captain', 'dual', 'mvp', 'medal-1']),
    );
    expect(symbols(el, 'symbols-marks')).toEqual([
      'question',
      'warning',
      'note',
    ]);
  });

  it('shows the bonus of a role from the domain and the new name of LR', () => {
    const el = render();
    expect(el.querySelector('[data-symbol="DEF"]')?.textContent).toContain(
      '±3',
    );
    expect(el.querySelector('[data-symbol="wl"]')?.textContent).toContain(
      'Раньше назывался LR',
    );
  });
});
