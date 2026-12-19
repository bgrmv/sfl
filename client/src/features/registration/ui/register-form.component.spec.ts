import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { RegistrationStatus } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { RegistrationService } from '../api/registration.service';
import { RegisterFormComponent } from './register-form.component';

const waiting: RegistrationStatus = {
  open: true,
  pending: {
    email: 'fan@gmail.test',
    suggested: { name: 'Ivan', surname: 'Fan' },
  },
};

function setup(status: RegistrationStatus) {
  const register = vi.fn(() => of({ registered: true }));
  const refresh = vi.fn(() => of({}));
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: { refresh, googleSignInUrl: () => '/rest/auth/google/start' },
      },
    ],
  });
  TestBed.overrideComponent(RegisterFormComponent, {
    set: {
      providers: [
        {
          provide: RegistrationService,
          useValue: { status: () => of(status), register },
        },
      ],
    },
  });
  const navigate = vi
    .spyOn(TestBed.inject(Router), 'navigateByUrl')
    .mockResolvedValue(true);
  const fixture = TestBed.createComponent(RegisterFormComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const type = (id: string, value: string) => {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const button = (label: string) =>
    [...el.querySelectorAll('button')].find(b =>
      b.textContent?.includes(label),
    ) as HTMLButtonElement;
  const consent = () => {
    const box = el.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const submit = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  return {
    el,
    fixture,
    input,
    type,
    button,
    consent,
    submit,
    register,
    refresh,
    navigate,
  };
}

describe('RegisterFormComponent (S8.20)', () => {
  it('does not fill in the suggestion of Google silently; a button takes it', () => {
    const { el, input, button, fixture } = setup(waiting);

    expect(el.textContent).toContain('fan@gmail.test');
    expect(input('register-name').value).toBe('');
    button('Use it').click();
    fixture.detectChanges();

    expect(input('register-name').value).toBe('Ivan');
    expect(input('register-surname').value).toBe('Fan');
  });

  it('asks only name and surname, no nickname', () => {
    const { el } = setup(waiting);
    expect(el.querySelectorAll('input.k-input')).toHaveLength(2);
    expect(el.textContent).not.toMatch(/nickname/i);
  });

  it('without the consent nothing is sent and the reason is shown', () => {
    const { el, type, submit, register } = setup(waiting);
    type('register-name', 'Ivan');
    type('register-surname', 'Fan');
    submit();

    expect(register).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'privacy policy',
    );
  });

  it('sends the form, takes the session and opens the profile', () => {
    const { type, consent, submit, register, refresh, navigate } =
      setup(waiting);
    type('register-name', ' Ivan ');
    type('register-surname', 'Petrov');
    consent();
    submit();

    expect(register).toHaveBeenCalledWith({
      name: 'Ivan',
      surname: 'Petrov',
      consent: true,
    });
    expect(refresh).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/profile');
  });

  it('an expired registration offers to start again; closed registration says so', () => {
    const expired = setup({ open: true, pending: null });
    expect(expired.el.querySelector('form')).toBeNull();
    expect(expired.el.textContent).toContain('Start again with Google');
    expect(
      expired.el.querySelector('a[href="/rest/auth/google/start"]'),
    ).toBeTruthy();

    const closed = setup({ open: false, pending: null });
    expect(closed.el.textContent).toContain('Registration is closed');
  });

  it('Create account opens once the name, the surname and the consent are there (S10.106)', () => {
    const { type, button, consent } = setup(waiting);

    expect(button('Create account').disabled).toBe(true);
    type('register-name', 'Ivan');
    type('register-surname', 'Petrov');
    expect(button('Create account').disabled).toBe(true);
    consent();
    expect(button('Create account').disabled).toBe(false);
  });
});
