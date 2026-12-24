import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { environment } from '../../environments/environment';
import { AccessTokenStore } from './access-token.store';

const API = new URL(`${environment.apiUrl}/`, document.baseURI);

/** Compared as the browser will send it: `..` and a missing protocol are resolved. */
function isOwnApi(address: string): boolean {
  if (!URL.canParse(address, document.baseURI)) return false;
  const url = new URL(address, document.baseURI);
  return url.origin === API.origin && url.pathname.startsWith(API.pathname);
}

/**
 * Puts the access token (from memory) into the header and lets the browser
 * send the HttpOnly refresh cookie (it goes to `/auth/*` only). Only for the
 * API of the league: the token opens the account, no other site gets it (S13.5).
 */
export const jwtInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isOwnApi(request.url)) return next(request);

  const accessToken = inject(AccessTokenStore).get();

  return next(
    request.clone({
      withCredentials: true,
      setHeaders: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    }),
  );
};
