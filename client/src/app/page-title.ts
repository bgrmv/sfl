import { LocationStrategy } from '@angular/common';
import { DOCUMENT, effect, inject, Service, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { language } from '@shared/i18n/language';
import { SHELL_TEXTS } from '@shared/i18n/shell';

/**
 * The title of the tab in the language of the page (S10.202). A route keeps its English title: it
 * is the key of the translation, and stays as it is where there is none (the admin area).
 *
 * The server writes a fuller title and the canonical address into the page it sends (S10.78):
 * "Team A 4:1 Team B", not "Game". A search engine reads them after the scripts have run, so they
 * stay while the person is on that first page.
 */
@Service()
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly document = inject(DOCUMENT);
  private readonly location = inject(LocationStrategy);
  private readonly ofRoute = signal<string | undefined>(undefined);
  /** The address the server wrote the title for is still open. */
  private readonly asServed = signal(false);

  /** Only a page for everybody has the link: the title of the others is of the whole site. */
  private readonly canonical = this.document.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  private readonly served = this.canonical ? this.title.getTitle() : '';
  private servedUrl: string | undefined;

  constructor() {
    super();
    effect(() => this.show());
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const { url } = snapshot;
    if (this.servedUrl === undefined || !this.isTouched()) {
      this.servedUrl = url;
    } else if (this.canonical) {
      // "Share" of a phone sends the canonical address, so it follows the person
      this.canonical.href = new URL(
        this.location.prepareExternalUrl(url),
        this.document.baseURI,
      ).href;
    }
    this.asServed.set(url === this.servedUrl);
    this.ofRoute.set(this.buildTitle(snapshot));
    this.show();
  }

  private show(): void {
    const english = this.ofRoute();
    if (english === undefined) return;
    if (this.served && language() === 'en' && this.asServed()) {
      this.title.setTitle(this.served);
      return;
    }
    const titles: Readonly<Record<string, string>> = SHELL_TEXTS().titles;
    this.title.setTitle(titles[english] ?? english);
  }

  /**
   * `/` opens `/home`, and a table writes its season into the address: not a choice of the person,
   * so for a bot the page stays the one the server described. An old browser cannot tell: it moves on.
   */
  private isTouched(): boolean {
    return (
      this.document.defaultView?.navigator.userActivation?.hasBeenActive ?? true
    );
  }
}
