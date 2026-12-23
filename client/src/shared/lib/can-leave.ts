import type { CanDeactivateFn } from '@angular/router';
import type { Observable } from 'rxjs';

/** A page that may hold changes not saved yet (S10.144). */
export interface CanLeave {
  canLeave(): boolean | Observable<boolean>;
}

/** The route guard of such a page: the page decides, asking the person if it must. */
export const canLeaveGuard: CanDeactivateFn<CanLeave> = page =>
  page?.canLeave() ?? true;
