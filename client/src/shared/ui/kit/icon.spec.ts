import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ICON_NAMES, IconComponent } from './icon';

const SPRITE = [
  'goal',
  'goal-head',
  'penalty',
  'own-goal',
  'assist',
  'mvp',
  'captain',
  'dual',
  'fan',
  'players',
  'chance',
  'score',
  'position',
  'pos-gk',
  'pos-def',
  'pos-mid',
  'pos-fwd',
];

function render(name: string) {
  const fixture = TestBed.createComponent(IconComponent);
  fixture.componentRef.setInput('name', name);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-icon sprite (S10.26)', () => {
  it('knows every symbol of docs/design/icons.svg', () => {
    for (const name of SPRITE) expect(ICON_NAMES).toContain(name);
  });

  it.each(SPRITE)('draws %s and hides it from screen readers', name => {
    const svg = render(name).querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.innerHTML.length).toBeGreaterThan(10);
    expect(svg.getAttribute('stroke')).toBe('currentColor');
  });

  it('draws the crest of a team as a filled shield in the colour of the text', () => {
    const path = render('crest').querySelector('svg path')!;
    expect(path.getAttribute('fill')).toBe('currentColor');
  });

  it('draws the handle of a moving panel as arrows to the four sides', () => {
    expect(render('move').querySelector('svg')!.innerHTML).toContain('path');
  });

  it('has a season and a career for the strength of a player (S10.152)', () => {
    for (const name of ['season', 'career'])
      expect(render(name).querySelector('svg')!.innerHTML, name).not.toBe('');
  });

  it('has the symbols of the admin menu: a list, a clock, a key and a comment', () => {
    for (const name of ['list', 'clock', 'key', 'comment'])
      expect(render(name).querySelector('svg')!.innerHTML, name).not.toBe('');
  });

  it('has the symbols of the stages of a game (S10.145)', () => {
    for (const name of [
      'flag',
      'calendar',
      'missing',
      'pencil',
      'hourglass',
      'check-circle',
      'skipped',
    ])
      expect(render(name).querySelector('svg')!.innerHTML, name).not.toBe('');
  });

  it('has the symbols of the saving: read only, on its way, to save, failed (S10.144)', () => {
    for (const name of ['eye', 'sync', 'save', 'cloud-off'])
      expect(render(name).querySelector('svg')!.innerHTML, name).not.toBe('');
  });

  it('has the symbols of the list tools: a filter and the two orders, by name and by points', () => {
    for (const name of ['filter', 'sort-name', 'sort-points'])
      expect(render(name).querySelector('svg')!.innerHTML, name).not.toBe('');
  });

  it('the podium of Statistics (S10.30) writes the places 1, 2 and 3 on its steps', () => {
    const svg = render('podium').querySelector('svg')!;
    expect([...svg.querySelectorAll('text')].map(t => t.textContent)).toEqual([
      '2',
      '1',
      '3',
    ]);
  });

  it('a weight: a main item is drawn bolder, a sub item thinner', () => {
    const width = (weight?: string) => {
      const fixture = TestBed.createComponent(IconComponent);
      fixture.componentRef.setInput('name', 'list');
      if (weight) fixture.componentRef.setInput('weight', weight);
      fixture.detectChanges();
      return Number(
        (fixture.nativeElement as HTMLElement)
          .querySelector('svg')!
          .getAttribute('stroke-width'),
      );
    };
    expect(width()).toBe(1.8);
    expect(width('bold')).toBeGreaterThan(width());
    expect(width('light')).toBeLessThan(width());
  });

  it('has the symbols of the admin groups: games, people, content', () => {
    for (const name of ['games', 'people', 'content'])
      expect(render(name).querySelector('svg')!.innerHTML, name).not.toBe('');
  });

  it('draws nothing for an unknown name', () => {
    expect(render('nope').querySelector('svg')!.innerHTML).toBe('');
  });
});
