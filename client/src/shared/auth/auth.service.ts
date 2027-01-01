import { hasAtLeast, type RankedRole } from '@sfl/domain';
import type {
  Features,
  MyPermissions,
  PermissionKey,
  Preferences,
} from '@sfl/schemas';
import { HttpErrorResponse } from '@angular/common/http';
import {
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  signal,
  Service,
} from '@angular/core';
import {
  catchError,
  EMPTY,
  finalize,
  map,
  Observable,
  of,
  ReplaySubject,
  retry,
  share,
  switchMap,
  tap,
  throwError,
  timer,
} from 'rxjs';
import { AccessTokenStore } from './access-token.store';
import { HttpService } from '@shared/api/http.service';
import { FeatureState } from '@shared/config/feature-state';
import { environment } from '@environment/environment';

interface User {
  id: string;
  /** The Google address of the own account; null for a user without one. */
  email: string | null;
  name?: string;
  surname?: string;
  /** The own photo in the league, if any; else the picture from Google is shown. */
  avatar?: string | null;
  roles: string[];
  /** How the pages open for the person (S10.169): read through `PreferencesStore`. */
  preferences?: Preferences;
  /** What the sign-in services said at the last sign-in; read-only (ADR 0026). */
  identities?: {
    provider: string;
    email: string | null;
    name: string | null;
    picture: string | null;
    lastSignInAt: string | null;
  }[];
}

/** The pauses before a refresh that got no answer is asked again: a deploy, a lost network (S8.37). */
export const REFRESH_RETRY_MS: readonly number[] = [1000, 2000, 4000];

const statusOf = (error: unknown) =>
  error instanceof HttpErrorResponse ? error.status : null;

/** The one answer that says there is no session; any other failure says nothing about it. */
export const isSessionGone = (error: unknown) => statusOf(error) === 401;

/** No network, or the server is down: worth asking again. */
const isUnreachable = (error: unknown) => {
  const status = statusOf(error);
  return status === 0 || (status !== null && status >= 500);
};

interface Session {
  accessToken: string;
  user: User;
}

@Service()
export class AuthService {
  private readonly httpService = inject(HttpService);
  private readonly accessToken = inject(AccessTokenStore);
  private readonly features = inject(FeatureState);

  private readonly _user = signal<User | null>(null);
  readonly user = this._user.asReadonly();

  public readonly isAdmin = computed(() => {
    return this.user()?.roles.some(role => role === 'ADMIN') ?? false;
  });

  /** A moderator or a higher role: a higher role has the rights of a lower one (S8.24). */
  public readonly isModerator = computed(() => this.atLeast('MODERATOR'));

  /** An editor or the admin: enters the data of the league (ADR 0030). */
  public readonly isEditor = computed(() => this.atLeast('EDITOR'));

  /** The actions open to the person (`GET /me/permissions`, S8.28); empty for a guest. */
  private readonly _permissions = signal<ReadonlySet<string>>(new Set());
  #permissionsReady: Promise<void> = Promise.resolve();

  /**
   * The action is open to the signed-in person: the threshold the owner set on the
   * page Roles and permissions. Reads a signal, so it works inside `computed`.
   * The server checks it again; this only hides what it would refuse.
   */
  public can(key: PermissionKey): boolean {
    return this._permissions().has(key);
  }

  /** Resolves when the actions of the current person are known: guards wait for it. */
  public permissionsReady(): Promise<void> {
    return this.#permissionsReady;
  }

  private loadPermissions(user: User | null) {
    if (!user) {
      this._permissions.set(new Set());
      this.#permissionsReady = Promise.resolve();
      return;
    }
    this.#permissionsReady = new Promise<void>(resolve => {
      this.httpService.get<MyPermissions>('me/permissions').subscribe({
        next: ({ keys }) => {
          if (this.user()?.id === user.id) this._permissions.set(new Set(keys));
          resolve();
        },
        // Without the list everything stays hidden; the server decides anyway
        error: () => {
          this._permissions.set(new Set());
          resolve();
        },
      });
    });
  }

  /** What a guest may see, asked at the start together with the session (S12.3). */
  #guestFeatures$: Observable<Features> | null = null;

  /** The feature flags for the role of the current person, a guest too (S8.29). */
  public loadFeatures(): void {
    const asked$ = this.user() ? null : this.#guestFeatures$;
    this.features.follow(
      asked$ ?? this.httpService.get<Features>('features'),
      this.user()?.id ?? 'guest',
    );
  }

  /** The role or a higher one; reads the user signal, so it works inside `computed`. */
  public atLeast(role: RankedRole): boolean {
    return hasAtLeast(this.user()?.roles ?? [], role);
  }

  /**
   * Tabs of one browser share the refresh cookie but not the memory. Signing
   * out in one tab signs out the others; signing in lets the others pick the
   * session up from the cookie.
   */
  readonly #channel =
    typeof BroadcastChannel === 'undefined'
      ? null
      : new BroadcastChannel('sfl-auth');

  constructor() {
    if (this.#channel) {
      this.#channel.onmessage = ({ data }) => {
        if (data === 'signed-out') {
          this.endSession();
        } else if (data === 'signed-in' && !this.user()) {
          this.refresh().subscribe({ error: () => undefined });
        }
      };
      inject(DestroyRef).onDestroy(() => this.#channel?.close());
    }

    // Back to the tab after a pause: the token is renewed before the first click
    // needs it (S8.30). A tab in the background renews nothing, so an idle
    // session still ends with its refresh cookie.
    // At the start the server may not have answered at all (S8.37): asked again here.
    const document = inject(DOCUMENT);
    const window = document.defaultView;
    const onOnline = () => {
      if (this.#unanswered) {
        this.refresh().subscribe({ error: () => undefined });
      }
    };
    const onVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        (this.#unanswered ||
          (this.user() && this.accessToken.isAboutToExpire()))
      ) {
        this.refresh().subscribe({ error: () => undefined });
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window?.addEventListener('online', onOnline);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisible);
      window?.removeEventListener('online', onOnline);
    });
  }

  /** The site opened without knowing if there is a session: the server did not answer. */
  #unanswered = false;

  /** One refresh at a time: parallel 401s wait for the same request. */
  #refreshing$: Observable<Session> | null = null;

  setUser(user: User | null) {
    this._user.set(user);
    this.loadPermissions(user);
    this.loadFeatures();
  }

  /**
   * At the start of the app: a valid refresh cookie gives the session back,
   * no cookie means a guest. Never fails, so the app always starts.
   *
   * The features of a guest are asked at the same time, a guest waits for one trip
   * to the server instead of two (S12.3). They come into force only when the server
   * has said that there is no session: a signed-in person never sees the site of a guest.
   */
  restoreSession(): Observable<void> {
    // Before S8.12 the token lay in localStorage: clean up what is left there
    try {
      localStorage.removeItem('accessToken');
    } catch {
      // storage is not available: nothing to clean
    }

    const answer = new ReplaySubject<Features>(1);
    this.#guestFeatures$ = answer;
    const asking = this.httpService.get<Features>('features').subscribe(answer);

    return this.refresh().pipe(
      tap(() => asking.unsubscribe()),
      map(() => undefined),
      catchError(error => {
        if (!isSessionGone(error)) {
          // Opens as for a guest; the cookie is still there, so the session may come back
          this.#unanswered = true;
          this.setUser(null);
        }
        return EMPTY;
      }),
      finalize(() => (this.#guestFeatures$ = null)),
    );
  }

  /**
   * A new access token and the user, from the HttpOnly refresh cookie. Only a 401
   * ends the session: a server that restarts at a deploy or a phone without a
   * network says nothing about it, the person stays signed in (S8.37).
   */
  refresh(): Observable<Session> {
    this.#refreshing$ ??= this.httpService.post<Session>('auth/refresh').pipe(
      retry({
        count: REFRESH_RETRY_MS.length,
        delay: (error, attempt) =>
          isUnreachable(error)
            ? timer(REFRESH_RETRY_MS[attempt - 1])
            : throwError(() => error),
      }),
      tap(({ accessToken, user }) => {
        this.#unanswered = false;
        this.accessToken.set(accessToken);
        this.setUser(user);
      }),
      catchError(error => {
        if (isSessionGone(error)) this.endSession();
        return throwError(() => error);
      }),
      finalize(() => (this.#refreshing$ = null)),
      share(),
    );

    return this.#refreshing$;
  }

  /** The user of the access token; a failure leaves the session as it is. */
  private loadUser(): Observable<unknown> {
    return this.httpService.get<User>('auth/whoami').pipe(
      tap(user => {
        if (user) {
          this.setUser(user);
        }
      }),
      catchError(() => of(null)),
    );
  }

  /**
   * The page of Google: the browser leaves the app. The server comes back to
   * `/connected` with the session in the refresh cookie (S8.13, S8.19).
   */
  googleSignInUrl(): string {
    return `${environment.apiUrl}/auth/google/start`;
  }

  /**
   * Local development only (S8.19): a session without Google, as the first
   * administrator or as the given user. The route does not exist in production.
   */
  devSignIn(userId?: string) {
    return this.httpService
      .post<{ userId?: string }, { accessToken: string }>(
        'auth/dev-sign-in',
        userId ? { userId } : {},
      )
      .pipe(
        tap(response => {
          if (response?.accessToken) this.accessToken.set(response.accessToken);
        }),
        // The sign-in ends when the user is known: the page after it (a route
        // with a guard) needs the role
        switchMap(response => {
          if (!response?.accessToken) return of(response);
          return this.loadUser().pipe(
            map(() => response),
            tap(() => this.#channel?.postMessage('signed-in')),
          );
        }),
      );
  }

  signOut() {
    return this.httpService.post<unknown>('auth/sign-out').pipe(
      tap(() => {
        this.endSession();
        this.#channel?.postMessage('signed-out');
      }),
    );
  }

  private endSession() {
    this.#unanswered = false;
    this.accessToken.set(null);
    this.setUser(null);
  }
}
