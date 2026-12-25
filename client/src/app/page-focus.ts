import {
  afterNextRender,
  DestroyRef,
  DOCUMENT,
  inject,
  Injector,
  Service,
} from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

const pathOf = (url: string) => url.split(/[?#]/)[0];

/**
 * A new page in a single page application: the browser does neither of the things it does for
 * a page of its own, so they are here (WCAG 2.4.1, 2.4.3; S11.11). The page starts from its top,
 * and the focus that left with the link of the old page goes to the content of the new one.
 * A change of the query (a view, a filter) is the same page: nothing moves.
 */
@Service()
export class PageFocusService {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private path?: string;
  private back = false;

  /** Follows the router until the owner is destroyed. */
  watch(destroy: DestroyRef): void {
    const events = this.router.events.subscribe(e => {
      if (e instanceof NavigationStart)
        this.back = e.navigationTrigger === 'popstate';
      if (e instanceof NavigationEnd) this.opened(pathOf(e.urlAfterRedirects));
    });
    destroy.onDestroy(() => events.unsubscribe());
  }

  /** To the content of the page, past the menu: the admin has its own `main` inside. */
  toContent(options?: FocusOptions): void {
    const content =
      this.document.querySelector<HTMLElement>('#main main') ??
      this.document.getElementById('main');
    content?.focus(options);
  }

  private opened(path: string): void {
    const first = this.path === undefined;
    const same = this.path === path;
    this.path = path;
    if (first || same) return;
    // Back and forward keep the place the browser gives
    if (!this.back) this.document.defaultView?.scrollTo(0, 0);
    afterNextRender(
      () => {
        if (this.lost()) this.toContent({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Nothing has the focus, or something that is not drawn any more (the closed menu of a phone) */
  private lost(): boolean {
    const active = this.document.activeElement;
    return (
      !active ||
      active === this.document.body ||
      active.checkVisibility?.() === false
    );
  }
}
