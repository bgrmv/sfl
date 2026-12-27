import { TestBed } from '@angular/core/testing';
import { FEATURE_FLAGS } from '@shared/config/feature-flags';
import { describe, expect, it } from 'vitest';
import { FanMarkComponent, fanGamesText } from './fan-mark';

function render(text = '') {
  const fixture = TestBed.createComponent(FanMarkComponent);
  fixture.componentRef.setInput('text', text);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-fan-mark (S10.141)', () => {
  it('alone it is the scarf named Fan for screen readers', () => {
    const mark = render().querySelector('[data-fan-mark]')!;
    expect(mark.getAttribute('role')).toBe('img');
    expect(mark.getAttribute('aria-label')).toBe('Fan');
    expect(mark.querySelector('svg')).not.toBeNull();
  });

  it('without FF_PUBLIC_GAME_FANS there is no mark at all', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FEATURE_FLAGS,
          useValue: { FF_PUBLIC_GAME_FANS: { enabled: false, dummy: false } },
        },
      ],
    });
    const el = render('Fan');
    expect(el.querySelector('[data-fan-mark], [data-fan-badge]')).toBeNull();
  });

  it('with words it is a badge with the scarf and the words', () => {
    const el = render('Fan · 7 games');
    expect(el.querySelector('[data-fan-mark]')).toBeNull();
    expect(el.querySelector('[data-fan-badge]')?.textContent?.trim()).toBe(
      'Fan · 7 games',
    );
  });
});

describe('fanGamesText (S10.141)', () => {
  it('counts the games, one game in the singular', () => {
    expect(fanGamesText(1)).toBe('Fan · 1 game');
    expect(fanGamesText(7)).toBe('Fan · 7 games');
  });
});
