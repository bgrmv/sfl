import { ChangeDetectionStrategy, Component } from '@angular/core';

import { AccessRequestComponent } from '../access-request/access-request.component';
import { SignInComponent } from '@features/auth-sign-in';
import { FeatureDirective } from '@shared/ui/kit';

@Component({
  selector: 'sfl-sign-in-page',
  imports: [SignInComponent, AccessRequestComponent, FeatureDirective],
  template: `
    <sfl-sign-in>
      <sfl-access-request *sflFeature="'FF_SIGN_IN_REQUEST'" />
    </sfl-sign-in>
  `,
  styleUrls: ['./sign-in-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignInPageComponent {}
