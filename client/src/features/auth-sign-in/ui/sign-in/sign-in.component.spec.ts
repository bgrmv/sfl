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

  it('sends the browser to the Google sign-in of the API, there is no password field (S8.19)', () => {
    const google = fixture.nativeElement.querySelector(
      'a[href$="/auth/google/start"]',
    ) as HTMLAnchorElement | null;

    expect(google?.textContent).toContain('Continue with Google');
    expect(
      fixture.nativeElement.querySelector('input[type="password"]'),
    ).toBeNull();
  });

  describe('a failed dev sign-in', () => {
    const API = 'https://sfl.com:3001/rest';
    const submit = (status: number, body: object) => {
      const http = TestBed.inject(HttpTestingController);
      component.onDevSignIn();
      http
        .expectOne(`${API}/auth/dev-sign-in`)
        .flush(body, { status, statusText: 'x' });
      fixture.detectChanges();
    };
    const alert = () =>
      fixture.nativeElement.querySelector(
        '[role="alert"]',
      ) as HTMLElement | null;

    it('tells that the route exists only on a local server, and stops the bar', () => {
      submit(404, {
        ok: false,
        error: { status: 404, code: 'NOT_FOUND', message: 'Not Found' },
      });

      expect(alert()?.textContent).toContain('only on a local server');
      expect(component.loading()).toBe(false);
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

    it('clears the error at the next attempt', () => {
      submit(500, {
        ok: false,
        error: { status: 500, code: 'INTERNAL_ERROR', message: 'x' },
      });
      component.onDevSignIn();
      fixture.detectChanges();

      expect(alert()).toBeNull();
      TestBed.inject(HttpTestingController).expectOne(
        `${API}/auth/dev-sign-in`,
      );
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
    vi.spyOn(auth, 'devSignIn').mockReturnValue(of({ accessToken: 't' }));
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigateByUrl')
      .mockResolvedValue(true);
    TestBed.createComponent(SignInComponent).componentInstance.onDevSignIn();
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
              FF_PUBLIC_PAGE_CONNECT: {
                ...FEATURES.FF_PUBLIC_PAGE_CONNECT,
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

    it('is not shown when the page is switched off (FF_PUBLIC_PAGE_CONNECT)', () => {
      expect(link(false)).toBeNull();
    });
  });
});
