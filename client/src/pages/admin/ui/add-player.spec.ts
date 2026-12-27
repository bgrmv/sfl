import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { PlayersService } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { UsersAdminService } from '../api/users-admin.service';
import { AdminNewPlayerPageComponent } from './admin-new-player.page';
import { QuickAddPlayerDialogComponent } from './quick-add-player-dialog';

const league = [
  {
    id: 'kite',
    displayName: 'Nikita O.',
    wholeName: 'Nikita Orlov',
    user: {
      nickname: 'Kite',
      initials: 'NO',
      id: 'u1',
      name: 'Nikita',
      surname: 'Orlov',
      archived: true,
    },
  },
  {
    id: 'falcon',
    displayName: 'Ivan P.',
    wholeName: 'Ivan Petrov',
    number: 7,
    user: { nickname: 'Falcon', id: 'u2', name: 'Ivan', surname: 'Petrov' },
  },
  {
    id: 'gone',
    displayName: 'Max B.',
    wholeName: 'Max Berg',
    user: {
      nickname: 'Rocket',
      id: 'u3',
      name: 'Max',
      surname: 'Berg',
      deceased: true,
    },
  },
];

function setup({
  dialog = null as string | null,
  roles = ['ADMIN'],
  find = () => of(league) as unknown,
} = {}) {
  const create = vi.fn((body: { nickname: string }) =>
    of([
      {
        id: 'new',
        displayName: 'Anna K.',
        wholeName: 'Anna Kalna',
        user: { id: 'u9', nickname: body.nickname },
      },
    ]),
  );
  const setState = vi.fn<(...args: unknown[]) => unknown>(() => of({}));
  const close = vi.fn();
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: AuthService, useValue: authStub(roles) },
      { provide: UsersAdminService, useValue: { setState } },
      { provide: MAT_DIALOG_DATA, useValue: { nickname: dialog ?? '' } },
      { provide: MatDialogRef, useValue: { close } },
    ],
  });
  const providers = [{ provide: PlayersService, useValue: { create, find } }];
  TestBed.overrideComponent(AdminNewPlayerPageComponent, {
    set: { providers },
  });
  TestBed.overrideComponent(QuickAddPlayerDialogComponent, {
    set: { providers },
  });
  const navigate = vi
    .spyOn(TestBed.inject(Router), 'navigate')
    .mockResolvedValue(true);
  const fixture =
    dialog === null
      ? TestBed.createComponent(AdminNewPlayerPageComponent)
      : TestBed.createComponent(QuickAddPlayerDialogComponent);
  document.body.append(fixture.nativeElement);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const type = (id: string, value: string) => {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const press = (label: string) => {
    [...el.querySelectorAll<HTMLElement>('button, [role=radio]')]
      .find(
        b =>
          b.textContent?.trim() === label ||
          b.getAttribute('aria-label') === label,
      )!
      .click();
    fixture.detectChanges();
  };
  const similar = () =>
    [...el.querySelectorAll('[data-similar]')].map(li =>
      li.getAttribute('data-similar'),
    );
  return {
    el,
    input,
    type,
    press,
    similar,
    create,
    setState,
    close,
    navigate,
  };
}

describe('adding a player (S10.46)', () => {
  it('Quick add hides the note and the birth date, and keeps what was typed', () => {
    const { el, type, press, input } = setup();

    type('pf-nickname', 'Comet');
    press('Quick add');
    expect(input('pf-nickname').value).toBe('Comet');
    expect(el.querySelector('#pf-note')).toBeNull();
    expect(el.querySelector('#pf-birth')).toBeNull();
    for (const id of ['pf-number', 'pf-since', 'pf-name', 'pf-surname'])
      expect(input(id)).not.toBeNull();

    // A field with something in it is sent, so it is not hidden
    press('Full profile');
    type('pf-note', 'The tall one');
    press('Quick add');
    expect(input('pf-note').value).toBe('The tall one');
  });

  it('"Add and add another" saves, empties the form and waits in the nickname', () => {
    const { type, press, input, create, navigate, similar } = setup();

    type('pf-nickname', 'Comet');
    type('pf-name', 'Anna');
    type('pf-surname', 'Kalna');
    press('Add and add another');

    expect(create).toHaveBeenCalledWith({
      nickname: 'Comet',
      user: { name: 'Anna', surname: 'Kalna' },
    });
    expect(navigate).not.toHaveBeenCalled();
    expect(input('pf-nickname').value).toBe('');
    expect(input('pf-surname').value).toBe('');
    expect(document.activeElement).toBe(input('pf-nickname'));
    // The one just added is already known to the check
    type('pf-nickname', 'Comett');
    expect(similar()).toEqual(['new']);
  });

  it('tells who may be the same person, before the player is added; it does not forbid', () => {
    const { el, type, press, similar, create } = setup();

    expect(similar()).toEqual([]);
    type('pf-nickname', 'Kit');
    expect(similar()).toEqual(['kite']);
    const row = el.querySelector('[data-similar="kite"]')!;
    expect(row.textContent).toContain('in the archive');
    expect(row.querySelector('sfl-avatar')?.textContent?.trim()).toBe('NO');
    expect(row.textContent).toContain('similar nickname');
    expect(row.querySelector('a')?.getAttribute('href')).toBe(
      '/admin/players/kite',
    );
    expect(el.querySelector('[role=status]')?.textContent).toContain(
      'Nikita Orlov',
    );

    type('pf-name', 'Иван');
    type('pf-surname', 'Петров');
    expect(similar()).toEqual(['falcon', 'kite']);
    press('Add and add another');
    expect(create).toHaveBeenCalled();
  });

  it('Restore brings the archived back instead of a second one', () => {
    const { el, type, press, setState } = setup();

    type('pf-nickname', 'Kite');
    press('Restore Nikita Orlov from the archive');
    expect(setState).toHaveBeenCalledWith('u1', 'active');
    expect(
      el.querySelector('[data-similar="kite"]')?.textContent,
    ).not.toContain('in the archive');
  });

  it('Restore is for who may open an account, and never for who has died', () => {
    const editor = setup({ roles: ['EDITOR'] });
    editor.type('pf-nickname', 'Kite');
    expect(editor.el.querySelector('[data-similar] button')).toBeNull();

    const admin = setup();
    admin.type('pf-nickname', 'Rocket');
    expect(admin.similar()).toEqual(['gone']);
    expect(admin.el.querySelector('[data-similar] button')).toBeNull();
  });

  it('a refused Restore is said, the player stays in the archive', () => {
    const { el, type, press, setState } = setup();
    setState.mockReturnValue(
      throwError(() => ({ error: { error: { message: 'No' } } })),
    );

    type('pf-nickname', 'Kite');
    press('Restore Nikita Orlov from the archive');
    expect(el.querySelector('[role=alert]')).not.toBeNull();
    expect(el.querySelector('[data-similar="kite"]')?.textContent).toContain(
      'in the archive',
    );
  });

  it('without the list of the league the check says it did not work', () => {
    const { el, type, similar } = setup({
      find: () => throwError(() => new Error('down')),
    });

    type('pf-nickname', 'Kite');
    expect(similar()).toEqual([]);
    expect(el.textContent).toContain('were not loaded');
  });

  it('without a nickname the draft looks for the new player by his name (S10.218)', () => {
    const { type, press, create, close } = setup({ dialog: 'Comet' });
    type('pf-nickname', '');
    type('pf-name', 'Anna');
    type('pf-surname', 'Kalna');
    press('Add player');
    expect(create).toHaveBeenCalledWith({
      user: { name: 'Anna', surname: 'Kalna' },
    });
    expect(close).toHaveBeenCalledWith('Anna Kalna');
  });

  it('the window of the draft starts with the name searched and closes with the player', () => {
    const { el, input, type, press, create, close, navigate } = setup({
      dialog: 'Comet',
    });

    expect(input('pf-nickname').value).toBe('Comet');
    expect(el.querySelector('#pf-note')).toBeNull();
    expect(el.textContent).not.toContain('Add and add another');
    type('pf-name', 'Anna');
    type('pf-surname', 'Kalna');
    press('Add player');
    expect(create).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledWith('Comet');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('the window closes with the restored player, or with nothing', () => {
    const { press, close } = setup({ dialog: 'Kite' });

    press('Restore Nikita Orlov from the archive');
    expect(close).toHaveBeenCalledWith('Kite');
    press('Cancel');
    expect(close).toHaveBeenLastCalledWith();
  });
});
