import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authRefreshInterceptor } from './auth-refresh.interceptor';
import { jwtInterceptor } from './jwt.interceptor';
import { AccessTokenStore } from './access-token.store';
import { AuthService, REFRESH_RETRY_MS } from './auth.service';
import { FeatureState } from '@shared/config/feature-state';
import { HttpService } from '@shared/api/http.service';

const API = 'https://sfl.com:3001/rest';
const user = { id: 'u1', email: 'admin@sfl.test', roles: ['ADMIN'] };
const ok = <T>(data: T) => ({ ok: true, data });
const failure = (status: number, code: string) => ({
  ok: false,
  error: { status, code, message: code },
});

describe('session in memory (S8.12)', () => {
  let http: HttpTestingController;
  let auth: AuthService;
  let token: AccessTokenStore;
  let api: HttpService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([jwtInterceptor, authRefreshInterceptor]),
        ),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    token = TestBed.inject(AccessTokenStore);
    api = TestBed.inject(HttpService);
  });

  it('knows the actions open to the person from the server, and forgets them on sign-out (S8.28)', async () => {
    auth.setUser({
      id: 'u1',
      email: 'e@gmail.test',
      roles: ['EDITOR'],
    } as never);
    http
      .expectOne(r => r.url.endsWith('/me/permissions'))
      .flush({ ok: true, data: { keys: ['games.edit'] } });
    await auth.permissionsReady();

    expect(auth.can('games.edit')).toBe(true);
    expect(auth.can('players.delete')).toBe(false);

    auth.setUser(null);
    expect(auth.can('games.edit')).toBe(false);
  });

  it('asks for the features of the person at the sign-in and of a guest at the sign-out (S8.29)', async () => {
    const features = TestBed.inject(FeatureState);
    const answer = (off: string[]) =>
      http
        .expectOne(r => r.url.endsWith('/features'))
        .flush({ ok: true, data: { on: [], off } });

    auth.setUser(user as never);
    answer([]);
    expect(features.flags().FF_PUBLIC_PAGE_TAGS.enabled).toBe(true);

    auth.setUser(null);
    answer(['FF_PUBLIC_PAGE_TAGS']);
    await features.ready();
    expect(features.flags().FF_PUBLIC_PAGE_TAGS.enabled).toBe(false);
  });

  afterEach(() => {
    // A signed-in person asks for the own actions (S8.28): not what these tests are about
    for (const req of http.match(r => r.url.endsWith('/me/permissions')))
      req.flush({ ok: true, data: { keys: [] } });
    // So are the features (S8.29)
    for (const req of http.match(r => r.url.endsWith('/features')))
      if (!req.cancelled) req.flush({ ok: true, data: { on: [], off: [] } });
    http.verify();
  });

  describe('restoreSession', () => {
    it('gives the session back from the refresh cookie', () => {
      auth.restoreSession().subscribe();

      const req = http.expectOne(`${API}/auth/refresh`);
      expect(req.request.method).toBe('POST');
      expect(req.request.withCredentials).toBe(true);
      req.flush(ok({ accessToken: 'new-token', user }));

      expect(token.get()).toBe('new-token');
      expect(auth.user()).toEqual(user);
      expect(auth.isAdmin()).toBe(true);
    });

    it('is a guest without a cookie and does not fail', () => {
      const done = vi.fn();
      auth.restoreSession().subscribe({ complete: done });

      http
        .expectOne(`${API}/auth/refresh`)
        .flush(failure(401, 'UNAUTHORIZED'), {
          status: 401,
          statusText: 'Unauthorized',
        });

      expect(done).toHaveBeenCalled();
      expect(token.get()).toBeNull();
      expect(auth.user()).toBeNull();
    });

    describe('the features of the start (S12.3)', () => {
      const isFeatures = (r: { url: string }) => r.url.endsWith('/features');
      const noSession = () =>
        http
          .expectOne(`${API}/auth/refresh`)
          .flush(failure(401, 'UNAUTHORIZED'), {
            status: 401,
            statusText: 'Unauthorized',
          });
      const tagsOn = () =>
        TestBed.inject(FeatureState).flags().FF_PUBLIC_PAGE_TAGS.enabled;

      it('are asked together with the session, a guest waits for one trip', async () => {
        auth.restoreSession().subscribe();
        http
          .expectOne(isFeatures)
          .flush(ok({ on: [], off: ['FF_PUBLIC_PAGE_TAGS'] }));
        // Nobody knows yet who this is
        expect(tagsOn()).toBe(true);

        noSession();
        await TestBed.inject(FeatureState).ready();
        expect(tagsOn()).toBe(false);
        http.expectNone(isFeatures);
      });

      it('the app waits for them when the session answers first', async () => {
        auth.restoreSession().subscribe();
        noSession();
        const opened = vi.fn();
        const ready = TestBed.inject(FeatureState).ready().then(opened);
        await Promise.resolve();
        expect(opened).not.toHaveBeenCalled();

        http
          .expectOne(isFeatures)
          .flush(ok({ on: [], off: ['FF_PUBLIC_PAGE_TAGS'] }));
        await ready;
        expect(tagsOn()).toBe(false);
      });

      it('a signed-in person never gets those of a guest', () => {
        auth.restoreSession().subscribe();
        const guest = http.expectOne(isFeatures);
        http
          .expectOne(`${API}/auth/refresh`)
          .flush(ok({ accessToken: 't', user }));

        expect(guest.cancelled).toBe(true);
        const own = http.expectOne(r => isFeatures(r) && r !== guest.request);
        expect(own.request.headers.get('Authorization')).toBe('Bearer t');
        own.flush(ok({ on: [], off: [] }));
        expect(tagsOn()).toBe(true);
      });

      it('a later sign-out asks again, the answer of the start is old', () => {
        auth.restoreSession().subscribe();
        http.expectOne(isFeatures).flush(ok({ on: [], off: [] }));
        noSession();

        auth.setUser(null);
        http
          .expectOne(isFeatures)
          .flush(ok({ on: [], off: ['FF_PUBLIC_PAGE_TAGS'] }));
        expect(tagsOn()).toBe(false);
      });
    });

    it('never writes the token to localStorage or sessionStorage', () => {
      const set = vi.spyOn(Storage.prototype, 'setItem');
      auth.restoreSession().subscribe();
      http
        .expectOne(`${API}/auth/refresh`)
        .flush(ok({ accessToken: 'secret-token', user }));

      expect(set).not.toHaveBeenCalled();
      set.mockRestore();
    });

    it('removes the token that an old version left in localStorage', () => {
      localStorage.setItem('accessToken', 'old');
      auth.restoreSession().subscribe();
      http
        .expectOne(`${API}/auth/refresh`)
        .flush(ok({ accessToken: 'n', user }));

      expect(localStorage.getItem('accessToken')).toBeNull();
    });
  });

  describe('the header', () => {
    it('carries the token from memory', () => {
      token.set('in-memory');
      api.get('teams').subscribe();

      const req = http.expectOne(`${API}/teams`);
      expect(req.request.headers.get('Authorization')).toBe('Bearer in-memory');
      req.flush(ok([]));
    });

    it('has no header without a token', () => {
      api.get('teams').subscribe();

      const req = http.expectOne(`${API}/teams`);
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush(ok([]));
    });
  });

  describe('an expired access token', () => {
    const unauthorized = { status: 401, statusText: 'Unauthorized' };

    it('is replaced once and the request is repeated with the new token', () => {
      token.set('expired');
      const result = vi.fn();
      api.get('games').subscribe(result);

      http
        .expectOne(`${API}/games`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);
      http
        .expectOne(`${API}/auth/refresh`)
        .flush(ok({ accessToken: 'fresh', user }));

      const retried = http.expectOne(`${API}/games`);
      expect(retried.request.headers.get('Authorization')).toBe('Bearer fresh');
      retried.flush(ok([{ id: 'g1' }]));

      expect(result).toHaveBeenCalledWith([{ id: 'g1' }]);
    });

    it('is refreshed once for parallel requests', () => {
      token.set('expired');
      api.get('games').subscribe();
      api.get('players').subscribe();

      http
        .expectOne(`${API}/games`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);
      http
        .expectOne(`${API}/players`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);

      http
        .expectOne(`${API}/auth/refresh`)
        .flush(ok({ accessToken: 'fresh', user }));

      http.expectOne(`${API}/games`).flush(ok([]));
      http.expectOne(`${API}/players`).flush(ok([]));
    });

    it('asks again as a guest when the session is gone too: a public route still answers (S8.30)', () => {
      token.set('expired');
      const result = vi.fn();
      api.get('games').subscribe(result);

      http
        .expectOne(`${API}/games`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);
      http
        .expectOne(`${API}/auth/refresh`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);

      const retried = http.expectOne(`${API}/games`);
      expect(retried.request.headers.has('Authorization')).toBe(false);
      retried.flush(ok([{ id: 'g1' }]));

      expect(result).toHaveBeenCalledWith([{ id: 'g1' }]);
      expect(token.get()).toBeNull();
    });

    it('does not ask as a guest when the refresh worked and the repeated request failed', () => {
      token.set('expired');
      const error = vi.fn();
      api.get('games').subscribe({ error });

      http
        .expectOne(`${API}/games`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);
      http
        .expectOne(`${API}/auth/refresh`)
        .flush(ok({ accessToken: 'fresh', user }));
      http.expectOne(`${API}/games`).flush(failure(403, 'FORBIDDEN'), {
        status: 403,
        statusText: 'Forbidden',
      });

      expect(error).toHaveBeenCalledTimes(1);
      expect(error.mock.calls[0][0].status).toBe(403);
    });

    it('passes the error of the guest request on when the session is gone and the route is closed', () => {
      token.set('expired');
      const error = vi.fn();
      api.get('games').subscribe({ error });

      http
        .expectOne(`${API}/games`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);
      http
        .expectOne(`${API}/auth/refresh`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);
      http
        .expectOne(`${API}/games`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);

      expect(error).toHaveBeenCalledTimes(1);
      expect(error.mock.calls[0][0].error.error.code).toBe('UNAUTHORIZED');
      expect(token.get()).toBeNull();
      expect(auth.user()).toBeNull();
    });

    it('does not try to refresh a request that had no token', () => {
      const error = vi.fn();
      api.get('games').subscribe({ error });

      http
        .expectOne(`${API}/games`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);

      expect(error).toHaveBeenCalled();
    });

    it('does not refresh after a failed dev sign-in', () => {
      const error = vi.fn();
      token.set('whatever');
      auth.devSignIn().subscribe({ error });

      http
        .expectOne(`${API}/auth/dev-sign-in`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);

      expect(error).toHaveBeenCalled();
    });
  });

  // S8.37: the server restarts at a deploy, a phone loses the network
  describe('a refresh without an answer', () => {
    const unauthorized = { status: 401, statusText: 'Unauthorized' };
    const refreshes = () => http.match(`${API}/auth/refresh`);
    const fail = (status: number) => {
      const [request, ...more] = refreshes();
      expect(more).toEqual([]);
      if (status) request.flush('', { status, statusText: 'x' });
      else request.error(new ProgressEvent('error'));
    };
    const failToTheEnd = async (status: number) => {
      fail(status);
      for (const delay of REFRESH_RETRY_MS) {
        await vi.advanceTimersByTimeAsync(delay);
        fail(status);
      }
    };

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it.each([0, 500, 502, 503])(
      '%i: is asked again, and the request goes on with the new token',
      async status => {
        token.set('expired');
        auth.setUser(user);
        const result = vi.fn();
        api.get('games').subscribe(result);
        http
          .expectOne(`${API}/games`)
          .flush(failure(401, 'UNAUTHORIZED'), unauthorized);

        fail(status);
        expect(auth.user()).toEqual(user);
        await vi.advanceTimersByTimeAsync(REFRESH_RETRY_MS[0]);
        refreshes()[0].flush(ok({ accessToken: 'fresh', user }));

        const repeated = http.expectOne(`${API}/games`);
        expect(repeated.request.headers.get('Authorization')).toBe(
          'Bearer fresh',
        );
        repeated.flush(ok([]));
        expect(result).toHaveBeenCalledWith([]);
      },
    );

    it('keeps the person signed in when the server never answers, and fails the request', async () => {
      token.set('expired');
      auth.setUser(user);
      const error = vi.fn();
      api.get('games').subscribe({ error });
      http
        .expectOne(`${API}/games`)
        .flush(failure(401, 'UNAUTHORIZED'), unauthorized);

      await failToTheEnd(502);

      // Not as a guest: a guest gets less, and the page would show it as the truth
      http.expectNone(`${API}/games`);
      expect(error.mock.calls[0][0].status).toBe(502);
      expect(auth.user()).toEqual(user);
      expect(token.get()).toBe('expired');
    });

    it('429: keeps the person signed in and does not press', async () => {
      token.set('t');
      auth.setUser(user);
      auth.refresh().subscribe({ error: () => undefined });

      fail(429);
      await vi.advanceTimersByTimeAsync(60_000);

      expect(refreshes()).toEqual([]);
      expect(auth.user()).toEqual(user);
    });

    it('401 after a failure still ends the session', async () => {
      token.set('t');
      auth.setUser(user);
      auth.refresh().subscribe({ error: () => undefined });

      fail(502);
      await vi.advanceTimersByTimeAsync(REFRESH_RETRY_MS[0]);
      refreshes()[0].flush(failure(401, 'UNAUTHORIZED'), unauthorized);

      expect(auth.user()).toBeNull();
      expect(token.get()).toBeNull();
    });

    it.each(['online', 'visibilitychange'])(
      'at the start: the site opens, and "%s" asks for the session again',
      async event => {
        const opened = vi.fn();
        auth.restoreSession().subscribe({ complete: opened });
        await failToTheEnd(0);
        expect(opened).toHaveBeenCalled();
        expect(auth.user()).toBeNull();

        (event === 'online' ? window : document).dispatchEvent(
          new Event(event),
        );
        refreshes()[0].flush(ok({ accessToken: 'back', user }));
        expect(auth.user()).toEqual(user);

        // The answer is known now: nothing more to ask
        window.dispatchEvent(new Event('online'));
        expect(refreshes()).toEqual([]);
      },
    );
  });

  it('sign-out clears the token and the user', () => {
    token.set('t');
    auth.setUser(user);
    auth.signOut().subscribe();

    http.expectOne(`${API}/auth/sign-out`).flush(ok({ accessToken: null }));

    expect(token.get()).toBeNull();
    expect(auth.user()).toBeNull();
  });

  describe('a token about to expire is renewed in advance (S8.30)', () => {
    /** A token of the shape of the API: only `exp` is read by the client. */
    const tokenFor = (seconds: number) => {
      const part = (value: object) =>
        btoa(JSON.stringify(value))
          .replace(/=+$/, '')
          .replace(/\+/g, '-')
          .replace(/\//g, '_');
      const exp = Math.floor(Date.now() / 1000) + seconds;
      return `${part({ alg: 'HS512' })}.${part({ _id: 'u1', exp })}.sig`;
    };

    const setVisibility = (state: DocumentVisibilityState) => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    afterEach(() => {
      delete (document as { visibilityState?: unknown }).visibilityState;
    });

    it('a request with a token that ends within a minute waits for a new one', () => {
      token.set(tokenFor(20));
      const result = vi.fn();
      api.get('games').subscribe(result);

      http
        .expectOne(`${API}/auth/refresh`)
        .flush(ok({ accessToken: 'fresh', user }));
      const req = http.expectOne(`${API}/games`);
      expect(req.request.headers.get('Authorization')).toBe('Bearer fresh');
      req.flush(ok([{ id: 'g1' }]));

      expect(result).toHaveBeenCalledWith([{ id: 'g1' }]);
    });

    it('a token with time left goes as it is', () => {
      const fresh = tokenFor(10 * 60);
      token.set(fresh);
      api.get('games').subscribe();

      http.expectNone(`${API}/auth/refresh`);
      const req = http.expectOne(`${API}/games`);
      expect(req.request.headers.get('Authorization')).toBe(`Bearer ${fresh}`);
      req.flush(ok([]));
    });

    it('parallel requests share one refresh', () => {
      token.set(tokenFor(5));
      api.get('games').subscribe();
      api.get('players').subscribe();

      http
        .expectOne(`${API}/auth/refresh`)
        .flush(ok({ accessToken: 'fresh', user }));
      http.expectOne(`${API}/games`).flush(ok([]));
      http.expectOne(`${API}/players`).flush(ok([]));
    });

    it('without a session the request goes as a guest', () => {
      token.set(tokenFor(5));
      const result = vi.fn();
      api.get('games').subscribe(result);

      http
        .expectOne(`${API}/auth/refresh`)
        .flush(failure(401, 'UNAUTHORIZED'), {
          status: 401,
          statusText: 'Unauthorized',
        });
      const req = http.expectOne(`${API}/games`);
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush(ok([]));

      expect(result).toHaveBeenCalledWith([]);
      expect(auth.user()).toBeNull();
    });

    it('coming back to the tab renews a token that is about to expire', () => {
      token.set(tokenFor(30));
      auth.setUser(user);

      setVisibility('visible');

      http
        .expectOne(`${API}/auth/refresh`)
        .flush(ok({ accessToken: 'fresh', user }));
      expect(token.get()).toBe('fresh');
    });

    it('coming back with time left, leaving the tab or a guest renew nothing', () => {
      token.set(tokenFor(10 * 60));
      auth.setUser(user);
      setVisibility('visible');

      token.set(tokenFor(30));
      setVisibility('hidden');

      token.set(null);
      auth.setUser(null);
      setVisibility('visible');

      http.expectNone(`${API}/auth/refresh`);
    });
  });

  describe('tabs of one browser', () => {
    let other: BroadcastChannel;

    beforeEach(() => {
      other = new BroadcastChannel('sfl-auth');
    });
    afterEach(() => other.close());

    it('signing out in another tab signs this one out', async () => {
      token.set('t');
      auth.setUser(user);

      other.postMessage('signed-out');

      await vi.waitFor(() => expect(auth.user()).toBeNull());
      expect(token.get()).toBeNull();
    });

    it('tells the other tabs about a sign-out', async () => {
      const received = vi.fn();
      other.onmessage = ({ data }) => received(data);
      token.set('t');

      auth.signOut().subscribe();
      http.expectOne(`${API}/auth/sign-out`).flush(ok({ accessToken: null }));

      await vi.waitFor(() =>
        expect(received).toHaveBeenCalledWith('signed-out'),
      );
    });

    it('a tab without a session takes it from the cookie after a sign-in elsewhere', async () => {
      other.postMessage('signed-in');

      await vi.waitFor(() =>
        http
          .expectOne(`${API}/auth/refresh`)
          .flush(ok({ accessToken: 'n', user })),
      );
      expect(auth.user()).toEqual(user);
    });

    it('a tab with a session does not ask again', async () => {
      auth.setUser(user);
      other.postMessage('signed-in');
      await new Promise(resolve => setTimeout(resolve, 50));

      http.expectNone(`${API}/auth/refresh`);
    });
  });
  it('the Google sign-in is a page of the API, not a request', () => {
    expect(auth.googleSignInUrl()).toBe(`${API}/auth/google/start`);
    http.expectNone(`${API}/auth/google/start`);
  });

  describe('devSignIn waits for the user', () => {
    const submit = (userId?: string) => {
      const done = vi.fn();
      auth.devSignIn(userId).subscribe({ next: done });
      const req = http.expectOne(`${API}/auth/dev-sign-in`);
      expect(req.request.body).toEqual(userId ? { userId } : {});
      req.flush(ok({ accessToken: 't' }));
      return done;
    };

    it('sends the user id when one is given', () => {
      submit('11111111-1111-4111-8111-111111111111');
      http.expectOne(`${API}/auth/whoami`).flush(ok(user));
    });

    it('does not finish before whoami answers, so the guard sees the role', () => {
      const done = submit();
      const whoami = http.expectOne(`${API}/auth/whoami`);

      expect(done).not.toHaveBeenCalled();
      expect(auth.isAdmin()).toBe(false);

      whoami.flush(ok(user));

      expect(done).toHaveBeenCalledTimes(1);
      expect(auth.isAdmin()).toBe(true);
    });

    it('still signs in when whoami fails', () => {
      const done = submit();
      http
        .expectOne(`${API}/auth/whoami`)
        .flush(failure(500, 'INTERNAL_ERROR'), {
          status: 500,
          statusText: 'x',
        });

      expect(done).toHaveBeenCalledTimes(1);
      expect(token.get()).toBe('t');
    });
  });
});
