import { DestroyRef, DOCUMENT, inject, Service } from '@angular/core';
import {
  type ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
} from '@angular/router';
import { Attention } from '@sfl/domain';
import {
  VISIT_MAX_SECONDS,
  type VisitInput,
  type VisitSection,
} from '@sfl/schemas';
import { environment } from '@environment/environment';
import { FeatureService } from '@shared/ui/kit/feature';
import { VISIT_SECTION_OF } from './visit-sections';

const ACTIONS = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const;

/** `players/:id`: the pattern of the open route, never its values. */
function patternOf(route: ActivatedRouteSnapshot): string {
  const parts: string[] = [];
  for (let r: ActivatedRouteSnapshot | null = route; r; r = r.firstChild) {
    if (r.routeConfig?.path) parts.push(r.routeConfig.path);
  }
  return parts.join('/');
}

/** The person asked every site not to follow them, or it is a robot. */
function refuses(navigator: Navigator): boolean {
  return (
    (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl ===
      true ||
    navigator.doNotTrack === '1' ||
    navigator.webdriver === true
  );
}

/**
 * Counts which section of the site was opened and for how long (S9.4, ADR 0046). Nothing is
 * written into the browser, and the message goes without the token and cookies: the server
 * cannot tell who sent it, nor that two messages came from one person.
 */
@Service()
export class VisitCounterService {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly features = inject(FeatureService);

  private attention = new Attention();
  private section: VisitSection | null = null;
  private opened = false;
  private path?: string;

  /** Follows the router until the owner is destroyed. */
  watch(destroy: DestroyRef): void {
    const view = this.document.defaultView;
    if (!view || refuses(view.navigator)) return;

    const end = new AbortController();
    const listen = { passive: true, capture: true, signal: end.signal };
    for (const action of ACTIONS)
      this.document.addEventListener(action, () => this.act(), listen);
    // The last moment a browser of a phone promises: it may never tell of the closing
    this.document.addEventListener(
      'visibilitychange',
      () => (this.isHidden() ? this.leave() : this.act()),
      listen,
    );

    const events = this.router.events.subscribe(e => {
      if (e instanceof NavigationEnd)
        this.open(e.urlAfterRedirects.split(/[?#]/)[0]);
    });
    destroy.onDestroy(() => {
      events.unsubscribe();
      end.abort();
    });
  }

  /** A new address is a new opening; a filter or a view of the same page is not. */
  private open(path: string): void {
    if (path === this.path) return;
    this.path = path;
    this.send();
    const pattern = patternOf(this.router.routerState.snapshot.root);
    this.section = VISIT_SECTION_OF[pattern] ?? null;
    this.opened = this.section !== null;
    this.attention = new Attention();
    // A tab opened in the background is not looked at yet
    if (!this.isHidden()) this.act();
  }

  private act(): void {
    if (this.section) this.attention.touch(performance.now());
  }

  private leave(): void {
    this.attention.pause(performance.now());
    this.send();
  }

  private isHidden(): boolean {
    return this.document.visibilityState === 'hidden';
  }

  private send(): void {
    const seconds = Math.min(
      this.attention.take(performance.now()),
      VISIT_MAX_SECONDS,
    );
    if (!this.section || (!this.opened && !seconds)) return;
    if (!this.features.isOn('FF_PUBLIC_SHELL_VISITS')) return;
    const visit: VisitInput = {
      section: this.section,
      opened: this.opened,
      seconds,
    };
    this.opened = false;
    // Not HttpClient: it adds the token and shows errors, and a closed page would cancel it
    void fetch(`${environment.apiUrl}/visits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(visit),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
    }).catch(() => undefined);
  }
}
