import {
  Directive,
  Injectable,
  TemplateRef,
  ViewContainerRef,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { FeatureState } from '@shared/config/feature-state';
import {
  FeatureFlag,
  FeatureKey,
  SHOW_DUMMY_MARKERS,
} from '@shared/config/feature-flags';

/**
 * Reads a signal, so inside `computed` and templates the answer follows the choice
 * of the owner (S8.29); a constant of a component keeps the value of its start.
 */
@Injectable({ providedIn: 'root' })
export class FeatureService {
  private readonly flags = inject(FeatureState).flags;
  readonly showMarkers = inject(SHOW_DUMMY_MARKERS);

  info(key: FeatureKey): FeatureFlag {
    return this.flags()[key];
  }
  isOn(key: FeatureKey): boolean {
    return this.flags()[key].enabled;
  }
  isDummy(key: FeatureKey): boolean {
    const f = this.flags()[key];
    return f.enabled && f.dummy;
  }
}

/** `<section *sflFeature="'FF_HOME_VOTE'">`: renders the block only when its flag is enabled. */
@Directive({ selector: '[sflFeature]' })
export class FeatureDirective {
  private readonly features = inject(FeatureService);
  private readonly tpl = inject(TemplateRef<unknown>);
  private readonly vcr = inject(ViewContainerRef);
  readonly sflFeature = input.required<FeatureKey>();

  /** Of its own flag only: a change of another one does not draw the block anew. */
  private readonly on = computed(() => this.features.isOn(this.sflFeature()));

  constructor() {
    effect(() => {
      const on = this.on();
      this.vcr.clear();
      if (on) {
        this.vcr.createEmbeddedView(this.tpl);
      }
    });
  }
}
