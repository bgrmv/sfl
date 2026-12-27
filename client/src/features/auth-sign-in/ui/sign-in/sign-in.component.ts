import {
  Component,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import type { ApiError } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { safeReturnUrl } from '@shared/auth/return-url';
import { finalize } from 'rxjs';
import { environment } from '@environment/environment';
import { ButtonDirective, PageDirective, PageLinkPipe } from '@shared/ui/kit';
import { ACCOUNT_TEXTS } from '@shared/i18n/account';
import { SIGN_IN_TEXTS } from '../../i18n';

/** Seen only by a developer, never on the site. */
const DEV = {
  button: 'Dev sign-in (first admin)', // i18n-same
  hint: 'Local development only: no Google, no password.', // i18n-same
  refused: 'Dev sign-in works only on a local server.', // i18n-same
};

/**
 * Google is the only way in (S8.19, ADR 0026): the person signs in with the
 * Google address the administrator set on the player, or by a link. There is
 * no password. Local development adds "Dev sign-in".
 */
@Component({
  selector: 'sfl-sign-in',
  imports: [PageDirective, PageLinkPipe, RouterModule, ButtonDirective],
  templateUrl: './sign-in.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./sign-in.component.css'],
})
export class SignInComponent {
  private router = inject(Router);

  private readonly route = inject(ActivatedRoute);

  private readonly authService = inject(AuthService);

  protected readonly t = SIGN_IN_TEXTS;

  protected readonly words = ACCOUNT_TEXTS;

  /** The page of Google; the browser leaves the app and comes back signed in. */
  readonly googleUrl = this.authService.googleSignInUrl();

  protected readonly dev = DEV;

  readonly devSignIn = environment.devSignIn;

  loading = signal(false);

  /** The reason why the sign-in failed; null when there is none. */
  errorMessage = signal<string | null>(null);

  onDevSignIn() {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.authService
      .devSignIn()
      .pipe(
        toResult(),
        // The bar stops on a success and on an error alike
        finalize(() => this.loading.set(false)),
      )
      .subscribe(result =>
        result.match({
          ok: response => {
            if (response) {
              // Back to the page the guard or a 401 took the person from
              this.router.navigateByUrl(
                safeReturnUrl(
                  this.route.snapshot.queryParamMap.get('returnUrl'),
                ),
              );
            }
          },
          err: error => this.errorMessage.set(signInErrorMessage(error)),
        }),
      );
  }
}

/** What the person on the page needs to read; the details stay in the console. */
function signInErrorMessage(error: ApiError): string {
  return error.code === 'NOT_FOUND' ? DEV.refused : apiErrorMessage(error);
}
