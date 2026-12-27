import {
  Directive,
  Injectable,
  Pipe,
  PipeTransform,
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
import { flagsOfPage, type PageLink } from '@shared/config/page-flags';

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

/** Is the page behind the link open to the person (S10.170). */
export const isPageOn = (features: FeatureService, link: PageLink): boolean =>
  flagsOfPage(link).every(key => features.isOn(key));

/** Draws the block while `on` is true. */
@Directive()
abstract class ShownWhile {
  private readonly tpl = inject(TemplateRef<unknown>);
  private readonly vcr = inject(ViewContainerRef);
  protected readonly features = inject(FeatureService);
  protected abstract isOn(): boolean;

  /** Of its own flags only: a change of another one does not draw the block anew. */
  private readonly on = computed(() => this.isOn());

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

/** `<section *sflFeature="'FF_PUBLIC_HOME_VOTE'">`: renders the block only when its flag is enabled. */
@Directive({ selector: '[sflFeature]' })
export class FeatureDirective extends ShownWhile {
  readonly sflFeature = input.required<FeatureKey>();
  protected isOn() {
    return this.features.isOn(this.sflFeature());
  }
}

/** `<a *sflPage="'/compare'" routerLink="/compare">`: a button into a page that is off is not there. */
@Directive({ selector: '[sflPage]' })
export class PageDirective extends ShownWhile {
  readonly sflPage = input.required<PageLink>();
  protected isOn() {
    return isPageOn(this.features, this.sflPage());
  }
}

/**
 * `[routerLink]="['/players', id] | sflPage"`: a name stays as text without its page.
 * Impure: the link is the same when the flags change.
 */
@Pipe({ name: 'sflPage', pure: false })
export class PageLinkPipe implements PipeTransform {
  private readonly features = inject(FeatureService);

  transform<T extends PageLink>(link: T | null): T | null {
    return link && isPageOn(this.features, link) ? link : null;
  }
}
