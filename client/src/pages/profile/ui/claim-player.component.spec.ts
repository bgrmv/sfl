import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PlayersService } from '@entities/player';
import { PlayerClaimsService } from '@entities/player-claim';
import type { PlayerClaim } from '@sfl/schemas';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ClaimPlayerComponent } from './claim-player.component';

const claim = (over: Partial<PlayerClaim> = {}): PlayerClaim => ({
  id: 'c1',
  status: 'pending',
  message: null,
  reason: null,
  createdAt: '2026-12-17T10:00:00.000Z',
  decidedAt: null,
  player: {
    id: 'p1',
    displayName: 'Falcon',
    nickname: 'Falcon',
    number: 7,
    name: 'Ivan',
    surname: null,
  },
  ...over,
});

function setup(mine: PlayerClaim | null) {
  const api = {
    mine: vi.fn(() => of(mine)),
    create: vi.fn(() => of(claim())),
    cancel: vi.fn(() => of(claim({ status: 'cancelled' }))),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [{ provide: MatSnackBar, useValue: { open: vi.fn() } }],
  });
  TestBed.overrideComponent(ClaimPlayerComponent, {
    set: {
      providers: [
        { provide: PlayerClaimsService, useValue: api },
        {
          provide: PlayersService,
          useValue: {
            find: () =>
              of([
                { id: 'p1', displayName: 'Falcon', number: 7 },
                { id: 'p2', displayName: 'Pike', number: 9 },
                { id: 'p5', displayName: 'Falco', number: 5 },
                {
                  id: 'p3',
                  displayName: 'Old',
                  number: 11,
                  user: { archived: true },
                },
                {
                  id: 'p4',
                  displayName: 'Late',
                  number: 12,
                  user: { deceased: true },
                },
              ]),
          },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(ClaimPlayerComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const type = (selector: string, value: string) => {
    const f = el.querySelector(selector) as HTMLInputElement;
    f.value = value;
    f.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const button = (label: string) =>
    [...el.querySelectorAll('button')].find(b =>
      b.textContent?.includes(label),
    ) as HTMLButtonElement | undefined;
  return { fixture, el, api, type, button };
}

describe('ClaimPlayerComponent (S10.91)', () => {
  it('a closed account is not offered (S8.32)', () => {
    const { el, type } = setup(null);
    for (const number of ['11', '12']) {
      type('#claim-search', number);
      expect(el.textContent).not.toMatch(/Old|Late/);
    }
  });

  it('finds the player by number, sends "This is me" with the message', () => {
    const { fixture, el, api, type, button } = setup(null);

    expect(button('This is me')!.disabled).toBe(true);
    type('#claim-search', '7');
    button('Falcon #7')!.click();
    type('#claim-message', ' I am number 7 ');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(api.create).toHaveBeenCalledWith({
      playerId: 'p1',
      message: 'I am number 7',
    });
    expect(el.textContent).toContain('waits for the staff');
  });

  it('a waiting claim can be cancelled, then a new one can be made', () => {
    const { fixture, el, api, button } = setup(claim());

    expect(el.textContent).toContain('Falcon #7');
    button('Cancel claim')!.click();
    fixture.detectChanges();

    expect(api.cancel).toHaveBeenCalledWith('c1');
    expect(el.querySelector('form')).toBeTruthy();
  });

  it('a refusal shows its reason above the form', () => {
    const { el } = setup(
      claim({ status: 'rejected', reason: 'Number 7 is another person' }),
    );
    expect(el.textContent).toContain('Number 7 is another person');
    expect(el.querySelector('form')).toBeTruthy();
  });

  it('the players found are one radio group: one Tab stop, the arrows choose (S11.15)', () => {
    const { fixture, el, type } = setup(null);
    document.body.append(el);
    type('#claim-search', 'falc');
    const radios = () => [...el.querySelectorAll<HTMLElement>('[role=radio]')];
    expect(radios()).toHaveLength(2);
    expect(radios().map(r => r.tabIndex)).toEqual([0, -1]);

    radios()[0].focus();
    radios()[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    fixture.detectChanges();

    expect(document.activeElement).toBe(radios()[1]);
    expect(radios().map(r => r.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
    ]);
    expect(radios().map(r => r.tabIndex)).toEqual([-1, 0]);
  });
});
