import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { tournamentView } from '@features/captains-next';
import { CaptainsPairsComponent } from './captains-pairs';

const game = (number: number, a: string, b: string, score: number[]) => ({
  status: 'published',
  number,
  metadata: {
    captainFirstDraft: a,
    captainSecondDraft: b,
    scoreFirstDraft: score[0],
    scoreSecondDraft: score[1],
  },
});
const players = [
  { id: 'f', displayName: 'Falcon' },
  { id: 'w', displayName: 'Wolf' },
  { id: 'l', displayName: 'Lynx' },
  { id: 'r', displayName: 'Raven' },
];
const words = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim();

/** Falcon beat Wolf twice, Lynx and Falcon won one each; Raven has not led a game. */
function render() {
  const fixture = TestBed.createComponent(CaptainsPairsComponent);
  fixture.componentRef.setInput(
    'rows',
    tournamentView({
      games: [
        game(1, 'f', 'w', [3, 1]),
        game(2, 'w', 'f', [0, 2]),
        game(3, 'f', 'l', [1, 0]),
        game(4, 'l', 'f', [4, 2]),
      ],
      recentCaptains: ['r'],
      players,
      current: true,
    }).rows,
  );
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('head to head: every captain has all their games (S10.216)', () => {
  const row = (page: HTMLElement, name: string) =>
    [...page.querySelectorAll('tbody tr')].find(
      tr => words(tr.querySelector('th')) === name,
    )!;
  const cells = (page: HTMLElement, name: string) => {
    const heads = [...page.querySelectorAll('thead th')].slice(1).map(words);
    return Object.fromEntries(
      [...row(page, name).querySelectorAll('td')].map((td, i) => [
        heads[i],
        [words(td), td.getAttribute('data-tone')],
      ]),
    );
  };

  it('a full row and a full column for each captain', () => {
    const page = render();
    expect(page.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(page.querySelectorAll('thead th')).toHaveLength(5);
    expect(page.querySelectorAll('td')).toHaveLength(16);
  });

  it('the same pair is seen from the captain of the row', () => {
    const page = render();
    expect(cells(page, 'Falcon')).toEqual({
      Falcon: ['', 'self'],
      Wolf: ['2–0–0', 'lead'],
      Lynx: ['1–0–1', 'even'],
      Raven: ['to play', 'none'],
    });
    expect(cells(page, 'Wolf')).toMatchObject({
      Falcon: ['0–0–2', 'trail'],
      Wolf: ['', 'self'],
      Lynx: ['to play', 'none'],
    });
    expect(cells(page, 'Lynx')['Falcon']).toEqual(['1–0–1', 'even']);
    expect(
      row(page, 'Wolf')
        .querySelector('[data-tone=trail]')
        ?.getAttribute('aria-label'),
    ).toBe('Wolf against Falcon: 0 wins, 0 draws, 2 losses');
  });

  it('on a phone every captain is named once with all opponents they met', () => {
    const list = [...render().querySelectorAll('.phone > li')].map(li => [
      words(li.querySelector('.who')),
      [...li.querySelectorAll('li')].map(words),
    ]);
    expect(Object.fromEntries(list)).toEqual({
      Falcon: ['Lynx 1–0–1', 'Wolf 2–0–0'],
      Wolf: ['Falcon 0–0–2'],
      Lynx: ['Falcon 1–0–1'],
      Raven: ['to play'],
    });
  });
});
