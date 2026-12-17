import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RegistrationService } from '@features/registration';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { SignInPageComponent } from './sign-in-page.component';

function setup(open: boolean) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: { ...authStub(null), googleSignInUrl: () => '/start' },
      },
    ],
  });
  TestBed.overrideComponent(SignInPageComponent, {
    set: {
      providers: [
        {
          provide: RegistrationService,
          useValue: { status: () => of({ open, pending: null }) },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(SignInPageComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SignInPageComponent (S8.20)', () => {
  it('with registration open a new person just continues with Google: no request form', () => {
    const el = setup(true);
    expect(el.querySelector('[data-testid="registration-hint"]')).toBeTruthy();
    expect(el.textContent).not.toContain('Request it');
  });

  it('with registration closed the request for access stays', () => {
    const el = setup(false);
    expect(el.querySelector('[data-testid="registration-hint"]')).toBeNull();
    expect(el.textContent).toContain('Request it');
  });
});
