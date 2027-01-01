import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, map, Observable, of, switchMap, throwError } from 'rxjs';

import { AccessTokenStore } from './access-token.store';
import { AuthService, isSessionGone } from './auth.service';

const AUTH_ROUTES = /\/auth\/(dev-sign-in|sign-out|refresh)(\?|$)/;

/**
 * Keeps the access token alive for the requests (S8.12, S8.30):
 *
 * - a token that ends within a minute is renewed through `/auth/refresh`
 *   before the request goes, so a pause on the page costs no failed request;
 * - a 401 to a request with a token (an expired one, clocks that differ) renews
 *   it once and repeats the request.
 *
 * Parallel requests share one refresh. The server answers 401 to a bad token on
 * public routes too (S8.30), so if the session is gone the request goes once
 * more as a guest: a public route still answers, a closed one passes its 401 on
 * (the body of the API error stays for `toResult`).
 */
export const authRefreshInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const accessToken = inject(AccessTokenStore);
  const withToken =
    request.headers.has('Authorization') && !AUTH_ROUTES.test(request.url);

  /** The request with a new token, or as a guest when there is no session. */
  const renewed = (): Observable<HttpRequest<unknown>> =>
    authService.refresh().pipe(
      map(() =>
        request.clone({
          setHeaders: { Authorization: `Bearer ${accessToken.get()}` },
        }),
      ),
      // Only the end of the session makes a guest: an error of the repeated request goes
      // on, and so does a server that did not answer (S8.37)
      catchError((error: unknown) =>
        isSessionGone(error)
          ? of(
              request.clone({
                headers: request.headers.delete('Authorization'),
              }),
            )
          : throwError(() => error),
      ),
    );

  if (withToken && accessToken.isAboutToExpire()) {
    return renewed().pipe(switchMap(repeated => next(repeated)));
  }

  return next(request).pipe(
    catchError((error: unknown) => {
      const expired =
        withToken && error instanceof HttpErrorResponse && error.status === 401;

      return expired
        ? renewed().pipe(switchMap(repeated => next(repeated)))
        : throwError(() => error);
    }),
  );
};
