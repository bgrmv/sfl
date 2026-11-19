import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ICON_NAMES, IconComponent } from './icon';

const SPRITE = [
  'goal',
  'goal-head',
  'penalty',
  'own-goal',
  'pass',
  'mvp',
  'captain',
  'transfer',
  'players',
  'chance',
  'score',
  'position',
  'pos-gk',
  'pos-def',
  'pos-mid',
  'pos-wing',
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

  it('draws nothing for an unknown name', () => {
    expect(render('nope').querySelector('svg')!.innerHTML).toBe('');
  });
});
