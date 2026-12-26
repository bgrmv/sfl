import { InjectionToken } from '@angular/core';
import { RELEASE_NOTES, type ReleaseNotes } from '@shared/lib/release-notes';

export const RELEASES_SOURCE = new InjectionToken<ReleaseNotes>(
  'notes of the releases',
  { providedIn: 'root', factory: () => RELEASE_NOTES },
);
