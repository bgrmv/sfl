import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PitchComponent, type PitchPlayer } from './charts';

function render(players: readonly PitchPlayer[]) {
  const fixture = TestBed.createComponent(PitchComponent);
  fixture.componentRef.setInput('players', players);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const falcon = { n: 9, name: 'Falcon', x: 22, y: 30, team: 'a' } as const;

describe('sfl-pitch: the position in the label of a player (S10.28)', () => {
  it('shows the tile of the position next to the name, with the stripe of the team', () => {
    const el = render([{ ...falcon, position: 'DEF', positionDetail: 'SEA' }]);
    const label = el.querySelector('.label')!;
    expect(label.textContent).toContain('Falcon');
    const tile = label.querySelector<HTMLElement>('sfl-position-tile')!;
    expect(tile.dataset['code']).toBe('DS');
    expect(tile.style.getPropertyValue('--team')).toBe(
      'var(--sfl-team-yellow)',
    );
  });

  it('reads every player with the full name of the position: the picture has one text alternative', () => {
    const el = render([
      { ...falcon, position: 'DEF', positionDetail: 'SEA' },
      { n: 11, name: 'Hawk', x: 64, y: 58, team: 'b' },
    ]);
    expect(el.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe(
      'Line-up map, 2 players: Falcon (Sea defender), Hawk',
    );
  });

  it('shows only the name when the position is not known', () => {
    const el = render([falcon]);
    expect(el.querySelector('.label')!.textContent!.trim()).toBe('Falcon');
    expect(el.querySelector('sfl-position-tile')).toBeNull();
  });
});
