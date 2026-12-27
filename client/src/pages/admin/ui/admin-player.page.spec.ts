import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { PlayersService } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminPlayerPageComponent } from './admin-player.page';

const player = {
  id: 'p1',
  displayName: 'Ivan Petrov',
  number: 14,
  isCaptain: false,
  note: 'The tall one',
  user: {
    name: 'Ivan',
    surname: 'Petrov',
    nickname: 'Twin',
    birthDate: '1991-03-02',
  },
};

function setup(
  roles = ['ADMIN'],
  over: object = {},
  answer = true,
  tournament: () => unknown = () =>
    of({ season: 2027, playerIds: ['p1', 'p2'] }),
) {
  const service = {
    tournamentEntrants: vi.fn(() => of({ season: 2027, playerIds: ['p2'] })),
    setTournament: vi.fn(tournament),
    findOne: vi.fn(() => of({ ...player, ...over })),
    patch: vi.fn(() => of(player)),
    anonymize: vi.fn(() => of(player)),
    delete: vi.fn(() => of(null)),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(roles) },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      {
        provide: MatDialog,
        useValue: { open: vi.fn(() => ({ afterClosed: () => of(answer) })) },
      },
    ],
  });
  TestBed.overrideComponent(AdminPlayerPageComponent, {
    set: { providers: [{ provide: PlayersService, useValue: service }] },
  });
  const fixture = TestBed.createComponent(AdminPlayerPageComponent);
  fixture.componentRef.setInput('id', 'p1');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find(
      b => b.textContent?.trim() === text,
    );
  return { el, fixture, service, button };
}

describe('AdminPlayerPageComponent (S10.106)', () => {
  it('shows the profile of the player in the fields, the person apart', () => {
    const { el } = setup();

    const value = (id: string) =>
      (el.querySelector(`#${id}`) as HTMLInputElement).value;
    expect(value('pf-nickname')).toBe('Twin');
    expect(value('pf-number')).toBe('14');
    expect(value('pf-birth')).toBe('2');
    expect(value('pf-birth-month')).toBe('03');
    expect(value('pf-birth-year')).toBe('1991');
    expect(value('pf-note')).toBe('The tall one');
    expect(el.textContent).toContain('Ivan Petrov');
    expect(
      [...el.querySelectorAll('a')]
        .find(a => a.textContent?.trim() === 'Public page')
        ?.getAttribute('href'),
    ).toBe('/players/p1');
  });

  it('Save sends every field: an emptied birth date is cleared', () => {
    const { el, fixture, service } = setup();

    for (const id of ['pf-birth', 'pf-birth-month', 'pf-birth-year']) {
      const part = el.querySelector(`#${id}`) as HTMLInputElement;
      part.value = '';
      part.dispatchEvent(
        new Event(id === 'pf-birth-month' ? 'change' : 'input'),
      );
    }
    fixture.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(service.patch).toHaveBeenCalledWith('p1', {
      nickname: 'Twin',
      number: 14,
      note: 'The tall one',
      position: null,
      positionDetail: null,
      startYear: null,
      user: {
        name: 'Ivan',
        surname: 'Petrov',
        surnameHidden: false,
        nicknameHidden: false,
        birthDate: null,
      },
    });
  });

  it('hides the surname of a player without a nickname (S10.218)', () => {
    const { el, fixture, service } = setup();
    const nickname = el.querySelector('#pf-nickname') as HTMLInputElement;
    nickname.value = '';
    nickname.dispatchEvent(new Event('input'));
    const tick = (name: string) =>
      el
        .querySelector<HTMLInputElement>(`input[formControlName=${name}]`)!
        .click();
    tick('surnameHidden');
    tick('nicknameHidden');
    fixture.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(service.patch).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({
        nickname: null,
        user: expect.objectContaining({
          surnameHidden: true,
          nicknameHidden: true,
        }),
      }),
    );
  });

  it('the usual position and the first year are changed with Save (S10.184)', () => {
    const { el, fixture, service } = setup(undefined, {
      position: 'DEF',
      positionDetail: 'SEA',
    });
    const picker = el.querySelector<HTMLElement>(
      'sfl-position-select [role=combobox]',
    )!;
    expect(picker.getAttribute('aria-label')).toContain('Usual position');
    picker.click();
    fixture.detectChanges();
    [...document.querySelectorAll<HTMLElement>('[role=gridcell]')]
      .find(c => c.getAttribute('aria-label')?.startsWith('Goalkeeper'))!
      .click();
    const year = el.querySelector('#pf-since') as HTMLInputElement;
    year.value = '2014';
    year.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(service.patch).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({
        position: 'GK',
        positionDetail: null,
        startYear: 2014,
      }),
    );
  });

  it('a first year outside the league is said and not sent (S10.184)', () => {
    const { el, fixture, service } = setup();
    const year = el.querySelector('#pf-since') as HTMLInputElement;
    for (const wrong of ['1979', '20', '2999']) {
      year.value = wrong;
      year.dispatchEvent(new Event('input'));
      year.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      expect(year.getAttribute('aria-invalid')).toBe('true');
    }
    expect(service.patch).not.toHaveBeenCalled();
  });

  it('says why there is no deletion, and shows the account without its address (S10.184)', () => {
    const { el } = setup(undefined, {
      user: {
        id: 'u1',
        name: 'Ivan',
        surname: 'Petrov',
        email: 'ivan@example.test',
        hasGoogle: true,
      },
    });
    expect(el.textContent).toContain('A player is never deleted');
    expect(el.querySelector('[data-account]')?.textContent).toContain(
      'Signed in with Google',
    );
    expect(el.querySelector('a[href="/admin/users/u1"]')).not.toBeNull();
    expect(el.innerHTML).not.toContain('ivan@example.test');
  });

  it('Anonymize and Archive live in the card, each after a confirmation', () => {
    const { service, button } = setup();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);

    button('Anonymize')!.click();
    expect(service.anonymize).toHaveBeenCalledWith('p1');
    button('Archive')!.click();
    expect(service.delete).toHaveBeenCalledWith('p1');
    expect(navigate).toHaveBeenCalledWith(['/admin/players']);
    expect(button('Delete')).toBeUndefined();
  });

  it('a closed account is said so and not archived again (S8.32)', () => {
    for (const [state, words] of [
      ['archived', 'In the archive'],
      ['deceased', 'Passed away'],
    ]) {
      const { el, button } = setup(undefined, {
        user: { id: 'u1', name: 'Ivan', surname: 'Petrov', [state]: true },
      });
      expect(el.textContent).toContain(words);
      expect(button('Archive')).toBeUndefined();
      expect(button('Anonymize')).toBeDefined();
      expect(el.querySelector('a[href="/admin/users/u1"]')).not.toBeNull();
    }
  });

  it('who may not delete players sees no Anonymize and no Archive', () => {
    const { button } = setup(['EDITOR']);

    expect(button('Anonymize')).toBeUndefined();
    expect(button('Archive')).toBeUndefined();
  });

  describe('the captains tournament of the working season (S10.138)', () => {
    const box = (el: HTMLElement) =>
      el.querySelector<HTMLInputElement>('input[data-tournament]');

    it('a moderator marks the player at once; the entrants are counted', () => {
      const { el, fixture, service } = setup(['MODERATOR']);
      expect(box(el)!.checked).toBe(false);
      expect(el.textContent).toContain('1 of 10 entrants');
      box(el)!.click();
      fixture.detectChanges();
      expect(service.setTournament).toHaveBeenCalledWith(
        'p1',
        expect.any(Number),
        true,
      );
      expect(box(el)!.checked).toBe(true);
      expect(el.textContent).toContain('2 of 10 entrants');
    });

    it('a refusal puts the box back', () => {
      const { el, fixture } = setup(['ADMIN'], {}, true, () =>
        throwError(() => ({ status: 409, code: 'CONFLICT', message: 'full' })),
      );
      box(el)!.click();
      fixture.detectChanges();
      expect(box(el)!.checked).toBe(false);
    });

    it('a plain user does not see it', () => {
      const { el } = setup(['USER']);
      expect(box(el)).toBeNull();
    });
  });
});
