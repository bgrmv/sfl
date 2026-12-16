import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Profile } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ProfileService } from '../api/profile.service';
import { ProfilePageComponent } from './profile.page';

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: 'u1',
  name: 'Ivan',
  surname: 'Petrov',
  nickname: null,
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
  player: { id: 'p1', nickname: 'Falcon', number: 9 },
  ...over,
});

function setup(value: Profile, update = vi.fn()) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { user: signal({ id: 'u1' }) } },
    ],
  });
  TestBed.overrideComponent(ProfilePageComponent, {
    set: {
      providers: [
        { provide: ProfileService, useValue: { get: () => of(value), update } },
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
  return { el, field, type, submit };
}

describe('ProfilePageComponent (S10.90)', () => {
  it('fills the own fields and shows what Google said, read-only', () => {
    const { el, field } = setup(profile());

    expect(field('profile-name').value).toBe('Ivan');
    expect(field('profile-surname').value).toBe('Petrov');
    expect(el.textContent).toContain('From Google');
    expect(el.textContent).toContain('Ivan G.');
    // Google data is text, never a field to edit
    expect(el.querySelectorAll('form input').length).toBe(3);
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

  it('says when no player is linked', () => {
    const { el } = setup(profile({ player: null }));

    expect(el.textContent).toContain('Not linked to a player');
  });

  it('lists the services with the date of the link', () => {
    const { el } = setup(profile());

    expect(el.textContent).toContain('linked 1 Dec 2026');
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
});
