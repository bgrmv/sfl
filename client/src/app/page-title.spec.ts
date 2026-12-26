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

  it('every public page has its title in the texts', () => {
    const known = Object.keys(SHELL_TEXTS().titles);
    expect(titlesOf(routes).filter(t => !known.includes(t))).toEqual([]);
  });
});
