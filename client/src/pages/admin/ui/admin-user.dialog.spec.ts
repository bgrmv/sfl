import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type { Profile } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import {
  AdminUserDialogComponent,
  type AdminUserDialogData,
} from './admin-user.dialog';

const profile: Profile = {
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
      name: 'Ivan From Google',
      picture: null,
      linkedAt: '2026-12-01T10:00:00.000Z',
      lastSignInAt: null,
    },
  ],
  player: { id: 'p1', nickname: 'Lynx', number: 7 },
};

function setup(data: AdminUserDialogData) {
  const close = vi.fn();
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: MAT_DIALOG_DATA, useValue: data },
      { provide: MatDialogRef, useValue: { close } },
    ],
  });
  const fixture = TestBed.createComponent(AdminUserDialogComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const type = (id: string, value: string) => {
    const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(
      `#${id}`,
    )!;
    input.value = value;
    input.dispatchEvent(
      new Event(input.tagName === 'SELECT' ? 'change' : 'input'),
    );
    fixture.detectChanges();
  };
  const submit = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  return { el, type, submit, close };
}

describe('AdminUserDialogComponent (S10.93)', () => {
  it('the card of a blocked account says why', () => {
    const { el } = setup({
      profile,
      blocked: { at: '2026-12-16T13:11:33.526Z', reason: 'Spam in comments' },
      send: vi.fn(),
    });

    expect(el.textContent).toContain('Spam in comments');
  });

  it('stays open with the answer of the server on an error', () => {
    const send = vi.fn(() =>
      throwError(() => ({ status: 409, error: { message: 'Already exists' } })),
    );
    const { el, submit, close } = setup({ profile, send });

    submit();

    expect(send).toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')).not.toBeNull();
  });

  it('the own card keeps the own address: the field is off and the address is sent as it is', () => {
    const send = vi.fn(() => of(profile));
    const { el, submit } = setup({ profile, send, self: true });

    const email = el.querySelector<HTMLInputElement>('#user-email')!;
    expect(email.disabled).toBe(true);
    expect(el.textContent).toContain(
      'Your own address is changed by another admin',
    );
    submit();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ivan@gmail.test' }),
    );
  });

  it('the card shows Google and the player and saves the own fields; an empty address is null', () => {
    const send = vi.fn(() => of(profile));
    const { el, type, submit, close } = setup({ profile, send });

    expect(el.textContent).toContain('Ivan From Google');
    expect(el.textContent).toContain('Lynx');
    expect(el.querySelector('#user-role')).toBeNull();

    type('user-nickname', ' ivan ');
    type('user-email', '');
    submit();

    expect(send).toHaveBeenCalledWith({
      name: 'Ivan',
      surname: 'Petrov',
      nickname: 'ivan',
      email: null,
    });
    expect(close).toHaveBeenCalledWith(profile);
  });
});
