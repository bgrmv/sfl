import { LocationStrategy } from '@angular/common';
import {
  ApplicationConfig,
  DOCUMENT,
  ErrorHandler,
  inject,
  provideAppInitializer,
} from '@angular/core';
import {
  provideRouter,
  TitleStrategy,
  withComponentInputBinding,
} from '@angular/router';

import { routes } from './app.routes';
import { preloadFirstPage } from './first-page';
import { HomeAddressStrategy } from './home-address';
import { PageTitleStrategy } from './page-title';
import {
  provideHttpClient,
  withInterceptors,
  withXhr,
} from '@angular/common/http';
import { GlobalErrorHandler } from '@shared/api/global-error-handler';
import { httpErrorInterceptor } from '@shared/api/http-error.interceptor';
import { authRefreshInterceptor } from '@shared/auth/auth-refresh.interceptor';
import { jwtInterceptor } from '@shared/auth/jwt.interceptor';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureState } from '@shared/config/feature-state';
import { LanguageStore } from '@shared/store/language.store';
import { provideHighcharts } from 'highcharts-angular';
import { lastValueFrom } from 'rxjs';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withComponentInputBinding()),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideHttpClient(
      withXhr(),
      // httpErrorInterceptor first: it sees the error after the refresh failed
      withInterceptors([
        httpErrorInterceptor,
        jwtInterceptor,
        authRefreshInterceptor,
      ]),
    ),
    // The session comes back from the refresh cookie before the first screen
    // and with it the features open to the role (S8.29)
    provideAppInitializer(async () => {
      preloadFirstPage(routes, inject(DOCUMENT).location.pathname);
      const auth = inject(AuthService);
      const features = inject(FeatureState);
      const language = inject(LanguageStore);
      await lastValueFrom(auth.restoreSession(), { defaultValue: undefined });
      await features.ready();
      await language.ready();
    }),
    { provide: LocationStrategy, useExisting: HomeAddressStrategy },
    { provide: TitleStrategy, useExisting: PageTitleStrategy },
    provideHighcharts({ instance: () => import('highcharts') }),
  ],
};
