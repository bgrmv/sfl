import { BUILD_INFO as GENERATED } from '../../environments/build-info.generated';

export interface BuildInfo {
  readonly version: string;
  readonly commit: string;
  readonly builtAt: string;
}

/** Version, commit and date of this build; written by `scripts/set-env.mjs` (ADR 0022). */
export const BUILD_INFO: BuildInfo = GENERATED;
