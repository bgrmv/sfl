import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { ROLE_RANK, type RankedRole } from '@sfl/domain';
import { BadgeComponent } from './primitives';

const LABEL: Record<RankedRole, string> = {
  ADMIN: 'Admin',
  EDITOR: 'Editor',
  MODERATOR: 'Moderator',
  USER: 'User',
};

const TONE: Record<RankedRole, 'accent' | 'default' | 'outline' | 'muted'> = {
  ADMIN: 'accent',
  EDITOR: 'default',
  MODERATOR: 'outline',
  USER: 'muted',
};

/** The level of a person: the highest of the roles, one badge (ADR 0030). */
@Component({
  selector: 'sfl-role-badge',
  imports: [BadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:inline-flex' },
  template: `
    @if (top(); as role) {
      <sfl-badge [tone]="tone[role]">{{ label[role] }}</sfl-badge>
    }
  `,
})
export class RoleBadgeComponent {
  readonly roles = input.required<readonly string[]>();
  protected readonly label = LABEL;
  protected readonly tone = TONE;
  protected readonly top = computed(() => {
    const ranked = this.roles().filter((r): r is RankedRole => r in ROLE_RANK);
    return ranked.sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a])[0] ?? null;
  });
}
