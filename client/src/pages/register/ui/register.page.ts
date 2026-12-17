import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RegisterFormComponent } from '@features/registration';
import { KIT } from '@shared/ui/kit';

/** The page Google sends a new person to when registration is open (S8.20). */
@Component({
  selector: 'sfl-register-page',
  imports: [RegisterFormComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page"
      style="max-width:520px"
    >
      <sfl-page-head
        title="Welcome to the league"
        lead="One step left: tell us who you are."
      />
      <sfl-card>
        <sfl-register-form />
      </sfl-card>
    </div>
  `,
})
export class RegisterPageComponent {}
