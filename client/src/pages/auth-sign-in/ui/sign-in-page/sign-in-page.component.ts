import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { SignInComponent } from '@features/auth-sign-in';
import { RegistrationService } from '@features/registration';
import { FeatureDirective } from '@shared/ui/kit';
import { catchError, map, of } from 'rxjs';

import { AccessRequestComponent } from '../access-request/access-request.component';
import { ACCESS_TEXTS } from '../../i18n';

/**
 * The sign-in page. When registration is open (S8.20) a new person simply
 * continues with Google, so the request for access (S8.26) is not offered.
 */
@Component({
  selector: 'sfl-sign-in-page',
  imports: [SignInComponent, AccessRequestComponent, FeatureDirective],
  providers: [RegistrationService],
  template: `
    <sfl-sign-in>
      @if (registrationOpen() === true) {
        <p
          class="k-hint"
          data-testid="registration-hint"
        >
          {{ t().newHere }}
        </p>
      } @else if (registrationOpen() === false) {
        <sfl-access-request *sflFeature="'FF_PUBLIC_SIGN_IN_REQUEST'" />
      }
    </sfl-sign-in>
  `,
  styleUrls: ['./sign-in-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignInPageComponent {
  protected readonly t = ACCESS_TEXTS;
  /** `undefined` while asking: neither the hint nor the form flashes. */
  protected readonly registrationOpen = toSignal(
    inject(RegistrationService)
      .status()
      .pipe(
        map(status => status.open),
        catchError(() => of(false)),
      ),
  );
}
