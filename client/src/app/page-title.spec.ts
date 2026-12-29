import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  provideRouter,
  Router,
  TitleStrategy,
  type Route,
} from '@angular/router';
import { showLanguage } from '@shared/i18n/language';
import { SHELL_TEXTS } from '@shared/i18n/shell';
import { afterEach, describe, expect, it } from 'vitest';
import { routes } from './app.routes';
import { PageTitleStrategy } from './page-title';

const titlesOf = (all: readonly Route[]): string[] =>
  all
    // The admin area comes last (S10.207); /states is a page for the developers
    .filter(r => r.path !== 'admin' && r.path !== 'states')
    .flatMap(r => [
      ...(typeof r.title === 'string' ? [r.title] : []),
      ...titlesOf(r.children ?? []),
    ]);

describe('the title of the tab (S10.202)', () => {
  afterEach(() => showLanguage('en'));

  it('follows the language of an open page; a title without a translation stays English', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'games', title: 'Games', children: [] },
          { path: 'server', title: 'Server', children: [] },
        ]),
        { provide: TitleStrategy, useExisting: PageTitleStrategy },
      ],
    });
    const router = TestBed.inject(Router);
    const title = TestBed.inject(Title);
    await router.navigateByUrl('/games');
    expect(title.getTitle()).toBe('Games');

    await SHELL_TEXTS.load('lv');
    showLanguage('lv');
    TestBed.tick();
    expect(title.getTitle()).toBe('Spēles');

    await router.navigateByUrl('/server');
    expect(title.getTitle()).toBe('Server');
  });

  describe('the page came from the server with its own title (S10.78)', () => {
    let link: HTMLLinkElement;
    const touched = (hasBeenActive: boolean) =>
      Object.defineProperty(navigator, 'userActivation', {
        value: { hasBeenActive },
        configurable: true,
      });
    const open = () => {
      link = document.createElement('link');
      link.rel = 'canonical';
      link.href = 'https://sfl.test/games';
      document.head.append(link);
      document.title = 'Games and scores · SFL';
      TestBed.configureTestingModule({
        providers: [
          provideRouter([
            { path: 'games', title: 'Games', children: [] },
            { path: 'captains', title: 'Captains', children: [] },
          ]),
          { provide: TitleStrategy, useExisting: PageTitleStrategy },
        ],
      });
      return TestBed.inject(Router);
    };
    afterEach(() => {
      link.remove();
      Reflect.deleteProperty(navigator, 'userActivation');
    });

    it('a bot reads the title and the address of the server, whatever the page adds by itself', async () => {
      touched(false);
      const router = open();
      await router.navigateByUrl('/games');
      await router.navigateByUrl('/games?season=26-27');
      expect(document.title).toBe('Games and scores · SFL');
      expect(link.href).toBe('https://sfl.test/games');
    });

    it('a person who goes on shares the page they see', async () => {
      const router = open();
      await router.navigateByUrl('/games');
      touched(true);
      await router.navigateByUrl('/captains?season=26-27');
      expect(document.title).toBe('Captains');
      expect(new URL(link.href).pathname).toBe('/captains');
      expect(new URL(link.href).search).toBe('?season=26-27');

      await router.navigateByUrl('/games');
      expect(document.title).toBe('Games and scores · SFL');
    });

    it('another language has its own short title', async () => {
      const router = open();
      await SHELL_TEXTS.load('lv');
      showLanguage('lv');
      await router.navigateByUrl('/games');
      expect(document.title).toBe('Spēles');
    });
  });

  it('every public page has its title in the texts', () => {
    const known = Object.keys(SHELL_TEXTS().titles);
    expect(titlesOf(routes).filter(t => !known.includes(t))).toEqual([]);
  });
});
