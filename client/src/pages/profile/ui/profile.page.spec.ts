import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Profile } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { PlayersService } from '@entities/player';
import { PlayerClaimsService } from '@entities/player-claim';
import { ClaimPlayerComponent } from './claim-player.component';
import { ProfileService } from '../api/profile.service';
import { ProfilePageComponent } from './profile.page';

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: 'u1',
  name: 'Ivan',
  surname: 'Petrov',
  surnameHidden: false,
  nickname: null,
  nicknameHidden: false,
  email: 'ivan@gmail.test',
  roles: ['USER'],
  identities: [
    {
      provider: 'google',
      email: 'ivan@gmail.test',
      name: 'Ivan G.',
      picture: null,
      linkedAt: '2026-12-01T10:00:00.000Z',
      lastSignInAt: '2026-12-15T10:00:00.000Z',
    },
  ],
  player: { id: 'p1', displayName: 'Falcon', number: 9 },
  avatar: null,
  fanGames: 0,
  ...over,
});

function setup(
  value: Profile,
  update = vi.fn(),
  extra: {
    roles?: string[];
    leave?: ReturnType<typeof vi.fn>;
    preferences?: boolean;
    setSurnameHidden?: ReturnType<typeof vi.fn>;
    setNicknameHidden?: ReturnType<typeof vi.fn>;
  } = {},
) {
  const signOut = vi.fn(() => of(null));
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: FEATURE_FLAGS,
        useValue: {
          ...FEATURES,
          FF_PUBLIC_PROFILE_PAGE: {
            ...FEATURES.FF_PUBLIC_PROFILE_PAGE,
            enabled: extra.preferences ?? true,
          },
        },
      },
      {
        provide: AuthService,
        useValue: {
          user: signal({ id: 'u1', roles: extra.roles ?? ['USER'] }),
          signOut,
        },
      },
    ],
  });
  TestBed.overrideComponent(ProfilePageComponent, {
    set: {
      providers: [
        {
          provide: ProfileService,
          useValue: {
            get: () => of(value),
            update,
            leave: extra.leave,
            setSurnameHidden: extra.setSurnameHidden,
            setNicknameHidden: extra.setNicknameHidden,
            birthday: () => of({ birthDate: null, visibility: 'hidden' }),
          },
        },
      ],
    },
  });
  TestBed.overrideComponent(ClaimPlayerComponent, {
    set: {
      providers: [
        { provide: PlayerClaimsService, useValue: { mine: () => of(null) } },
        { provide: PlayersService, useValue: { find: () => of([]) } },
      ],
    },
  });
  const fixture = TestBed.createComponent(ProfilePageComponent);
  fixture.detectChanges();
  TestBed.tick();
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const field = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const type = (id: string, value: string) => {
    field(id).value = value;
    field(id).dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const submit = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  return { el, field, type, submit, fixture };
}

describe('ProfilePageComponent (S10.90)', () => {
  it('the made up data export is shown only with FF_PUBLIC_PROFILE_PAGE', () => {
    const text = (preferences: boolean) =>
      setup(profile(), vi.fn(), { preferences }).el.textContent;
    expect(text(true)).toContain('Download my data');
    expect(text(false)).not.toContain('Download my data');
    expect(text(false)).toContain('Delete my account');
  });

  it('the birthday is for who has a player: the site greets players (S10.180)', () => {
    const card = (value: Profile) =>
      setup(value).el.querySelector('sfl-birthday-card');
    expect(card(profile())).not.toBeNull();
    expect(card(profile({ player: null }))).toBeNull();
  });

  it('a fan sees the scarf with the games he came to, apart from the role (S10.141)', () => {
    const { el } = setup(profile({ fanGames: 7 }));
    expect(el.querySelector('[data-fan-badge]')?.textContent?.trim()).toBe(
      'Fan · 7 games',
    );
    expect(setup(profile()).el.querySelector('[data-fan-badge]')).toBeNull();
  });

  it.each([
    ['https://lh3.googleusercontent.com/a/ivan', 1],
    ['http://lh3.googleusercontent.com/a/ivan', 0],
    ['data:image/svg+xml,<svg/>', 0],
  ])(
    'the picture of the account: %s is shown %i times (S8.6)',
    (src, times) => {
      const [google] = profile().identities;
      const { el } = setup(
        profile({ identities: [{ ...google, picture: src }] }),
      );
      expect(el.querySelectorAll(`img[src="${src}"]`).length).toBe(times);
    },
  );

  it('fills the own fields and shows what Google said, read-only', () => {
    const { el, field } = setup(profile());

    expect(field('profile-name').value).toBe('Ivan');
    expect(field('profile-surname').value).toBe('Petrov');
    expect(el.textContent).toContain('From Google');
    expect(el.textContent).toContain('Ivan G.');
    // Google data is text, never a field to edit
    expect(el.querySelector('form')!.querySelectorAll('input').length).toBe(3);
  });

  it('marks the linked player with a link to the page', () => {
    const { el } = setup(profile());

    expect(el.textContent).toContain('Linked to the player');
    expect(el.textContent).toContain('Falcon');
    expect(el.textContent).toContain('№ 9');
    expect(el.querySelector('a[href="/players/p1"]')?.textContent).toContain(
      'Open my page',
    );
  });

  it('without a player offers "This is me" (S10.91)', () => {
    const { el } = setup(profile({ player: null }));

    expect(el.textContent).toContain('Not linked to a player');
    expect(el.querySelector('sfl-claim-player')).toBeTruthy();
  });

  it('lists the services with the date of the link', () => {
    const { el } = setup(profile());

    expect(el.textContent).toContain('linked 1 December 2026');
    expect(el.textContent).toContain('cannot be disconnected');
  });

  it('saves the own fields, an empty nickname as none', () => {
    const update = vi.fn(() => of(profile({ name: 'Vanya' })));
    const { type, submit, el } = setup(profile(), update);

    type('profile-name', ' Vanya ');
    submit();

    expect(update).toHaveBeenCalledWith({
      name: 'Vanya',
      surname: 'Petrov',
      nickname: null,
    });
    expect(el.textContent).toContain('Saved');
  });

  describe('my surname on the site (S10.168)', () => {
    const press = (page: ReturnType<typeof setup>, text: string) => {
      [
        ...page.el.querySelectorAll<HTMLElement>(
          'sfl-name-choice[part=surname] button',
        ),
      ]
        .find(b => b.textContent?.trim() === text)!
        .click();
      page.fixture.detectChanges();
    };
    const seen = (page: ReturnType<typeof setup>) =>
      page.el.querySelector('sfl-name-choice[part=surname] [role="status"]')
        ?.textContent;

    it('open until I hide it; saved at once, what I was typing stays', () => {
      const setSurnameHidden = vi.fn((surnameHidden: boolean) =>
        of(profile({ surnameHidden })),
      );
      const page = setup(profile(), vi.fn(), { setSurnameHidden });
      expect(seen(page)).toContain('"Ivan Petrov"');
      page.type('profile-name', 'Ivo');

      press(page, 'Hide');
      expect(setSurnameHidden).toHaveBeenCalledWith(true);
      expect(seen(page)).toContain('"Ivan P."');
      expect(page.field('profile-name').value).toBe('Ivo');

      press(page, 'Show');
      expect(setSurnameHidden).toHaveBeenLastCalledWith(false);
      expect(seen(page)).toContain('"Ivan Petrov"');
    });

    it('a refusal is told and the choice stays as it was', () => {
      const page = setup(profile(), vi.fn(), {
        setSurnameHidden: vi.fn(() => throwError(() => new Error('down'))),
      });
      press(page, 'Hide');
      expect(
        page.el.querySelector('sfl-name-choice[part=surname] [role="alert"]'),
      ).not.toBeNull();
      expect(seen(page)).toContain('"Ivan Petrov"');
    });

    it('nothing to hide without a surname', () => {
      const { el } = setup(profile({ surname: '' }));
      expect(el.querySelector('sfl-name-choice[part=surname]')).toBeNull();
    });
  });

  describe('my nickname on the site (S10.218)', () => {
    const choice = (page: ReturnType<typeof setup>) =>
      page.el.querySelector('sfl-name-choice[part=nickname]');

    it('shown until I hide it; saved at once, the example is the hint at my name', () => {
      const setNicknameHidden = vi.fn((nicknameHidden: boolean) =>
        of(profile({ nickname: 'Vanya', nicknameHidden })),
      );
      const page = setup(profile({ nickname: 'Vanya' }), vi.fn(), {
        setNicknameHidden,
      });
      const seen = () =>
        choice(page)?.querySelector('[role="status"]')?.textContent;
      const press = (text: string) => {
        [...choice(page)!.querySelectorAll<HTMLElement>('button')]
          .find(b => b.textContent?.trim() === text)!
          .click();
        page.fixture.detectChanges();
      };
      expect(seen()).toContain('"Ivan «Vanya» Petrov"');

      press('Hide');
      expect(setNicknameHidden).toHaveBeenCalledWith(true);
      expect(seen()).toContain('"Ivan Petrov"');
      expect(page.field('profile-nickname').value).toBe('Vanya');

      press('Show');
      expect(setNicknameHidden).toHaveBeenLastCalledWith(false);
      expect(seen()).toContain('"Ivan «Vanya» Petrov"');
    });

    it('nothing to hide without a nickname', () => {
      expect(choice(setup(profile()))).toBeNull();
    });
  });

  it('says why the server refused', () => {
    const update = vi.fn(() =>
      throwError(() => ({
        status: 409,
        code: 'CONFLICT',
        message: 'The nickname is taken',
      })),
    );
    const { type, submit, el } = setup(profile(), update);

    type('profile-nickname', 'Owl');
    submit();

    expect(el.querySelector('[role=alert]')?.textContent).toContain('taken');
  });

  it('deletes the own account after a confirmation and signs out (S8.20)', () => {
    const leave = vi.fn(() => of({ deleted: true }));
    const { el, fixture } = setup(profile(), vi.fn(), { leave });
    const button = (label: string) =>
      [...el.querySelectorAll('button')].find(b =>
        b.textContent?.includes(label),
      ) as HTMLButtonElement;

    button('Delete my account').click();
    fixture.detectChanges();
    expect(leave).not.toHaveBeenCalled();
    button('Yes, delete my account').click();
    fixture.detectChanges();

    expect(leave).toHaveBeenCalledOnce();
    expect(TestBed.inject(AuthService).signOut).toHaveBeenCalled();
  });

  it('an administrator is told to pass the role on, there is no delete button', () => {
    const { el } = setup(profile(), vi.fn(), { roles: ['ADMIN'] });
    expect(el.textContent).toContain('passes the role on');
    expect(
      [...el.querySelectorAll('button')].some(b =>
        b.textContent?.includes('Delete my account'),
      ),
    ).toBe(false);
  });

  it('Save stays closed while a field is wrong: no name, a nickname of one letter (S10.106)', () => {
    const { el, type } = setup(profile(), vi.fn());
    const save = () =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find(
        b => b.type === 'submit',
      )!;

    expect(save().disabled).toBe(false);
    type('profile-name', '  ');
    expect(save().disabled).toBe(true);
    type('profile-name', 'Ivan');
    type('profile-nickname', 'x');
    expect(save().disabled).toBe(true);
  });
});
