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
    expect(symbols(el, 'symbols-details')).toEqual([
      'DS',
      'DC',
      'DD',
      'MS',
      'MH',
      'MC',
      'MA',
      'MD',
      'FS',
      'FC',
      'FD',
    ]);
    expect(symbols(el, 'symbols-tile')).toEqual([
      'side-sea',
      'side-center',
      'side-dune',
      'team',
    ]);
    expect(symbols(el, 'symbols-metrics')).toEqual([
      'W',
      'D',
      'L',
      'pm',
      'wl',
      'form',
    ]);
    // The icons of the numbers of a player, as in the selects and the draft (S10.127)
    expect(symbols(el, 'symbols-stats')).toEqual([
      'place',
      'games',
      'points',
      'goals',
      'assists',
      'plusMinus',
      'balance',
      'strength',
      'strengthCareer',
    ]);
    // The strength of STATS (S10.152): the season and the career
    expect(
      el.querySelector(
        '[data-testid="symbols-stats"] [data-symbol="strengthCareer"] sfl-icon svg',
      )?.innerHTML,
    ).toContain('rect');
    expect(
      el.querySelector(
        '[data-testid="symbols-stats"] [data-symbol="balance"] sfl-icon',
      ),
    ).not.toBeNull();
    // The place is the podium of Statistics (S10.30), not the star of MVP
    const place = el.querySelector(
      '[data-testid="symbols-stats"] [data-symbol="place"] sfl-icon svg',
    )!;
    expect([...place.querySelectorAll('text')].map(t => t.textContent)).toEqual(
      ['2', '1', '3'],
    );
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
      expect.arrayContaining([
        'captain',
        'dual',
        'remove-player',
        'mvp',
        'medal-1',
        'draw',
      ]),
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

  it('writes each direction with its code, short form and names in both languages (S10.113)', () => {
    const el = render();
    const dd = el.querySelector('[data-symbol="DD"]')!.textContent!;
    expect(dd).toContain('DD');
    expect(dd).toContain('Дюнный защитник');
    expect(dd).toContain('DEF · DUNE');
    expect(dd).toContain('Dune defender');
    expect(el.querySelector('[data-symbol="MH"]')?.textContent).toContain(
      'Опорный полузащитник',
    );
  });
});
