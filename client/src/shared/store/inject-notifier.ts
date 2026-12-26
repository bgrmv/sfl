import { ApplicationRef, inject } from '@angular/core';
import type { MatSnackBarConfig } from '@angular/material/snack-bar';
import type { ApiError } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { isGlobalApiError } from '@shared/api/global-error';
import { MESSAGE_TEXTS } from '@shared/i18n/messages';

export interface Notifier {
  /** A short confirmation of a user action ("Player saved"). */
  success(message: string): void;
  /**
   * Reports a failed request; returns the text shown, for the state. A network
   * error and a 5xx are already shown by `httpErrorInterceptor`: here they are
   * only logged, so the person sees one notification, not two.
   */
  error(error: ApiError): string;
  /** Reports a failure that is not an API answer (a rule, a missing item). */
  fail(message: string): void;
  /** A notice that is not an error of a store (an expired session); no log. */
  notice(message: string): void;
}

/** An error stays longer and is coloured as one (styles: `.sfl-snack-error` in kit.scss). */
const ERROR = { duration: 10000, panelClass: 'sfl-snack-error' };

type SnackBar = typeof import('@angular/material/snack-bar');

/** The snack bar is a file of its own: the first page does not wait for Material (S12.3). */
let loaded: SnackBar | null = null;

const loadSnackBar = async (): Promise<SnackBar> =>
  (loaded ??= await import('@angular/material/snack-bar'));

/**
 * Brings the snack bar once the first page stands: without it a lost connection could not be
 * reported, because its own file would need that connection. A failure is not one of the
 * person: the next notification asks again.
 */
export async function preloadNotifier(): Promise<void> {
  await loadSnackBar().catch(() => undefined);
}

/**
 * The rule of the client: every action of the user gets an answer. A store
 * calls `success` after the server accepted a change and `error` when it did
 * not. The only place with the snack bar; global failures (S3.10) come here
 * from `httpErrorInterceptor` and `GlobalErrorHandler`.
 */
export function injectNotifier(): Notifier {
  // Of the app, not of the screen: the screen that asked may be gone when the file arrives
  const app = inject(ApplicationRef).injector;
  const open = (
    message: string,
    action: string | undefined,
    config: MatSnackBarConfig,
  ) => {
    const show = ({ MatSnackBar }: SnackBar) =>
      app.get(MatSnackBar).open(message, action, config);
    if (loaded) show(loaded);
    else loadSnackBar().then(show).catch(console.error);
  };

  return {
    success: message => {
      open(message, undefined, {
        duration: 3000,
        panelClass: 'sfl-snack-success',
      });
    },
    error: error => {
      const message = apiErrorMessage(error);
      console.error(error);
      if (!isGlobalApiError(error)) {
        open(message, MESSAGE_TEXTS().close, ERROR);
      }
      return message;
    },
    fail: message => {
      console.error(message);
      open(message, MESSAGE_TEXTS().close, ERROR);
    },
    notice: message => {
      open(message, MESSAGE_TEXTS().close, { duration: 10000 });
    },
  };
}
