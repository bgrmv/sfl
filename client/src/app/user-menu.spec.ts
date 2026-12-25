import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { UserMenuComponent } from './user-menu';

const ivan = {
  id: 'u1',
  email: 'ivan@gmail.test',
  name: 'Ivan',
  surname: 'Petrov',
  roles: ['ADMIN'],
  identities: [
    {
      provider: 'google',
      email: 'ivan@gmail.test',
      name: 'Ivan P',
      picture: 'https://lh3.googleusercontent.com/a/ivan',
      lastSignInAt: null,
    },
  ],
};

function setup(user: object = ivan) {
  const signOut = vi.fn(() => of(true));
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { user: signal(user), signOut } },
    ],
  });
  const fixture = TestBed.createComponent(UserMenuComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const trigger = el.querySelector<HTMLButtonElement>(
    'button.user-menu__trigger',
  )!;
  const open = () => {
    trigger.click();
    fixture.detectChanges();
  };
  return { el, fixture, trigger, open, signOut };
}

describe('the account menu under the avatar', () => {
  it('is a button with the photo from Google, closed at first', () => {
    const { el, trigger } = setup();

    expect(trigger.getAttribute('aria-label')).toBe('Account: Ivan Petrov');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.querySelector('img')?.getAttribute('src')).toBe(
      'https://lh3.googleusercontent.com/a/ivan',
    );
    expect(el.querySelector('.user-menu__panel')).toBeNull();
  });

  it('opens with the name, the surname, the address, the role and Sign out', () => {
    const { el, trigger, open } = setup();

    open();

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const panel = el.querySelector('.user-menu__panel')!;
    expect(panel.textContent).toContain('Ivan Petrov');
    expect(panel.textContent).toContain('ivan@gmail.test');
    expect(panel.querySelector('sfl-role-badge')?.textContent?.trim()).toBe(
      'Admin',
    );
  });

  it('signs out from the menu', () => {
    const { el, open, signOut } = setup();

    open();
    [...el.querySelectorAll('button')]
      .find(b => b.textContent?.trim() === 'Sign out')!
      .click();

    expect(signOut).toHaveBeenCalled();
  });

  it('Escape closes it and gives the focus back to the avatar', () => {
    const { el, fixture, trigger, open } = setup();

    open();
    el.querySelector('.user-menu__panel')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();

    expect(el.querySelector('.user-menu__panel')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('without a photo shows the initials', () => {
    const { trigger } = setup({ ...ivan, identities: [] });

    expect(trigger.querySelector('img')).toBeNull();
    expect(trigger.textContent?.trim()).toBe('IP');
  });

  it('closes when the focus leaves it (S11.11)', () => {
    const { el, fixture, trigger, open } = setup();
    open();
    const leave = (to: Element) => {
      trigger.dispatchEvent(
        new FocusEvent('focusout', { relatedTarget: to, bubbles: true }),
      );
      fixture.detectChanges();
    };
    leave(el.querySelector('.user-menu__panel button')!);
    expect(el.querySelector('.user-menu__panel')).not.toBeNull();
    leave(document.body);
    expect(el.querySelector('.user-menu__panel')).toBeNull();
  });
});
