import { effect, inject, Service, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { SHELL_TEXTS } from '@shared/i18n/shell';

/**
 * The title of the tab in the language of the page (S10.202). A route keeps its English title: it
 * is the key of the translation, and stays as it is where there is none (the admin area).
 */
@Service()
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly ofRoute = signal<string | undefined>(undefined);

  constructor() {
    super();
    effect(() => this.show());
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.ofRoute.set(this.buildTitle(snapshot));
    this.show();
  }

  private show(): void {
    const english = this.ofRoute();
    if (english === undefined) return;
    const titles: Readonly<Record<string, string>> = SHELL_TEXTS().titles;
    this.title.setTitle(titles[english] ?? english);
  }
}
