import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../environments/environment';
import { AccessTokenStore } from './access-token.store';
import { jwtInterceptor } from './jwt.interceptor';

const api = (path: string) => environment.apiUrl + path;

describe('jwtInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let token: AccessTokenStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([jwtInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    token = TestBed.inject(AccessTokenStore);
  });

  afterEach(() => http.verify());

  it('puts the token from memory into Authorization', () => {
    token.set('abc');
    client.get(api('/x')).subscribe();

    const request = http.expectOne(api('/x')).request;
    expect(request.headers.get('Authorization')).toBe('Bearer abc');
  });

  it('sends no Authorization header without a token', () => {
    client.get(api('/x')).subscribe();

    expect(http.expectOne(api('/x')).request.headers.has('Authorization')).toBe(
      false,
    );
  });

  it('sends cookies to the API (the refresh cookie is HttpOnly)', () => {
    client.get(api('/x')).subscribe();

    expect(http.expectOne(api('/x')).request.withCredentials).toBe(true);
  });

  it('reads the token on every request, not once', () => {
    client.get(api('/a')).subscribe();
    http.expectOne(api('/a')).flush({});

    token.set('later');
    client.get(api('/b')).subscribe();

    expect(http.expectOne(api('/b')).request.headers.get('Authorization')).toBe(
      'Bearer later',
    );
  });

  // S13.5: the token opens the account, so nobody but the API gets it
  it.each([
    ['another site', () => 'https://example.com/rest/players'],
    [
      'a site whose name begins as ours',
      () =>
        new URL(environment.apiUrl, document.baseURI).origin +
        '.evil.com/rest/x',
    ],
    ['a path that begins as the API', () => environment.apiUrl + '-other/x'],
    ['a path that leaves the API', () => environment.apiUrl + '/../other'],
    ['an address without a protocol', () => '//example.com/rest/x'],
  ])('sends neither the token nor cookies to %s', (_name, address) => {
    token.set('abc');
    const url = address();
    client.get(url).subscribe();

    const request = http.expectOne(url).request;
    expect(request.headers.has('Authorization')).toBe(false);
    expect(request.withCredentials).toBe(false);
  });
});
