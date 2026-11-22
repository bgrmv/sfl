import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { SignInComponent } from './sign-in.component';

describe('SignInComponent', () => {
  let component: SignInComponent;
  let fixture: ComponentFixture<SignInComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SignInComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
      ],
    });
    fixture = TestBed.createComponent(SignInComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('a failed sign-in', () => {
    const API = 'https://sfl.com:3001/rest';
    const submit = (status: number, body: object) => {
      const http = TestBed.inject(HttpTestingController);
      component.onSubmit();
      http
        .expectOne(`${API}/auth/sign-in`)
        .flush(body, { status, statusText: 'x' });
      fixture.detectChanges();
    };
    const alert = () =>
      fixture.nativeElement.querySelector(
        '[role="alert"]',
      ) as HTMLElement | null;

    it('tells that the email or the password is wrong, and stops the bar', () => {
      submit(401, {
        ok: false,
        error: { status: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' },
      });

      expect(alert()?.textContent).toContain('Wrong email or password.');
      expect(component.loading()).toBe(false);
      expect(
        fixture.nativeElement.querySelector('mat-progress-bar'),
      ).toBeNull();
    });

    it('tells about too many attempts', () => {
      submit(429, {
        ok: false,
        error: { status: 429, code: 'TOO_MANY_REQUESTS', message: 'x' },
      });

      expect(alert()?.textContent).toContain('Too many attempts');
    });

    it('shows something for a server error too, not silence', () => {
      submit(500, {
        ok: false,
        error: { status: 500, code: 'INTERNAL_ERROR', message: 'x' },
      });

      expect(alert()?.textContent).toContain('Server error');
      expect(component.loading()).toBe(false);
    });

    it('shows something when the server does not answer', () => {
      const http = TestBed.inject(HttpTestingController);
      component.onSubmit();
      http.expectOne(`${API}/auth/sign-in`).error(new ProgressEvent('error'));
      fixture.detectChanges();

      expect(alert()?.textContent).toContain('No connection');
      expect(component.loading()).toBe(false);
    });

    it('clears the error at the next attempt', () => {
      submit(401, {
        ok: false,
        error: { status: 401, code: 'UNAUTHORIZED', message: 'x' },
      });
      component.onSubmit();
      fixture.detectChanges();

      expect(alert()).toBeNull();
      TestBed.inject(HttpTestingController).expectOne(`${API}/auth/sign-in`);
    });
  });
});

describe('SignInComponent return to the page', () => {
  const signInFrom = (returnUrl: string | null) => {
    TestBed.configureTestingModule({
      imports: [SignInComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}),
            },
          },
        },
      ],
    });
    const auth = TestBed.inject(AuthService);
    vi.spyOn(auth, 'signIn').mockReturnValue(of({ accessToken: 't' }));
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigateByUrl')
      .mockResolvedValue(true);
    TestBed.createComponent(SignInComponent).componentInstance.onSubmit();
    return navigate;
  };

  it('goes back to the page from returnUrl after the sign-in', () => {
    expect(signInFrom('/games/create')).toHaveBeenCalledWith('/games/create');
  });

  it('goes home without returnUrl', () => {
    expect(signInFrom(null)).toHaveBeenCalledWith('/');
  });

  it('ignores a returnUrl that leads to another site', () => {
    expect(signInFrom('https://evil.example')).toHaveBeenCalledWith('/');
  });

  describe('the link "Ask the league administrator"', () => {
    const link = (connectOn: boolean) => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [SignInComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          provideNoopAnimations(),
          {
            provide: FEATURE_FLAGS,
            useValue: {
              ...FEATURES,
              FF_PAGE_CONNECT: {
                ...FEATURES.FF_PAGE_CONNECT,
                enabled: connectOn,
              },
            },
          },
        ],
      });
      const f = TestBed.createComponent(SignInComponent);
      f.detectChanges();
      return f.nativeElement.querySelector('a[href="/connect"]');
    };

    it('leads to the connect page while the page exists', () => {
      expect(link(true)).not.toBeNull();
    });

    it('is not shown when the page is switched off (FF_PAGE_CONNECT)', () => {
      expect(link(false)).toBeNull();
    });
  });
});
