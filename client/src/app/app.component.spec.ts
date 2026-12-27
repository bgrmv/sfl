import { ApplicationRef, PendingTasks } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NotificationCountsStore } from '@entities/notification';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { GameNoteStore } from '@features/game-note';
import { FeatureState } from '@shared/config/feature-state';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { showLanguage } from '@shared/i18n/language';
import { SHELL_TEXTS } from '@shared/i18n/shell';
import { AppComponent } from './app.component';

function render(roles: string[] | null) {
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AppComponent, { set: { providers: [] } });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: NotificationCountsStore,
        useValue: { total: () => 3, watch: vi.fn() },
      },
      {
        provide: AuthService,
        useValue: { ...authStub(roles ?? null), signOut: vi.fn() },
      },
    ],
  });
  const fixture = TestBed.createComponent(AppComponent);
  fixture.detectChanges();
  return fixture;
}
const setup = (roles: string[] | null) =>
  render(roles).nativeElement as HTMLElement;

/** The menu before S10.191: what the site shows while its flag is off */
async function renderOldMenu() {
  const fixture = render(null);
  TestBed.inject(FeatureState).follow(
    of({ on: [], off: ['FF_PUBLIC_SHELL_MENU_MORE'] }),
    'guest',
  );
  await fixture.whenStable();
  return fixture;
}

const adminLink = (roles: string[] | null) =>
  setup(roles).querySelector<HTMLAnchorElement>('header a.admin-link');

describe('AppComponent: the main menu', () => {
  it('the flag swaps the new menu and the old one: there is always one', async () => {
    const el = setup(null);
    expect(el.querySelector('header sfl-site-menu nav')).not.toBeNull();
    expect(el.querySelector('.main-nav, .burger')).toBeNull();

    const old = (await renderOldMenu()).nativeElement as HTMLElement;
    expect(old.querySelector('sfl-site-menu')).toBeNull();
    expect(old.querySelector('header .main-nav')).not.toBeNull();
    expect(old.querySelector('header .burger')).not.toBeNull();
  });

  it('every page of the old menu has a bold icon', async () => {
    const el = (await renderOldMenu()).nativeElement as HTMLElement;
    const links = [...el.querySelectorAll('.main-nav a')];
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      const svg = a.querySelector('sfl-icon svg');
      expect(svg?.innerHTML, a.textContent!).not.toBe('');
      expect(Number(svg?.getAttribute('stroke-width'))).toBeGreaterThan(1.8);
    }
  });
});

describe('AppComponent: the menu follows the flags of the person (S8.29)', () => {
  it('without a reload: a page switched off leaves the menu', async () => {
    const fixture = await renderOldMenu();
    const hrefs = () =>
      [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll(
          '.main-nav a',
        ),
      ].map(a => a.getAttribute('href'));
    expect(hrefs()).toContain('/tags');
    expect(hrefs()).toContain('/stats');

    TestBed.inject(FeatureState).follow(
      of({
        on: [],
        off: [
          'FF_PUBLIC_SHELL_MENU_MORE',
          'FF_PUBLIC_PAGE_TAGS',
          'FF_PUBLIC_PAGE_STATS',
        ],
      }),
      'guest',
    );
    await fixture.whenStable();
    expect(hrefs()).not.toContain('/tags');
    expect(hrefs()).not.toContain('/stats');
    expect(hrefs()).toContain('/games');
  });
});

describe('AppComponent: the language (S10.202)', () => {
  afterEach(() => showLanguage('en'));

  it.each([
    ['ru', 'Перейти к содержанию', 'Матчи', 'Мы чтим традиции'],
    ['lv', 'Pāriet uz saturu', 'Spēles', 'Mēs godājam savas tradīcijas'],
  ] as const)(
    '%s: the header, the menu and the footer of an open page change at once',
    async (next, skip, games, footer) => {
      const fixture = render(null);
      const el = fixture.nativeElement as HTMLElement;
      const inMenu = () =>
        el.querySelector('header nav a[href="/games"]')!.textContent!.trim();
      expect(inMenu()).toBe('Games');

      await SHELL_TEXTS.load(next);
      showLanguage(next);
      await fixture.whenStable();
      expect(el.querySelector('.skip')!.textContent!.trim()).toBe(skip);
      expect(inMenu()).toBe(games);
      expect(el.querySelector('footer h2')!.textContent).toBe(footer);
    },
  );
});

describe('AppComponent: the choice of the language (S10.203)', () => {
  it.each([[null], [['USER']]])(
    'is in the header of a guest and of a signed-in person, with its flag only: %s',
    async roles => {
      const fixture = render(roles);
      const el = fixture.nativeElement as HTMLElement;
      const flag = async (on: string[], off: string[]) => {
        TestBed.inject(FeatureState).follow(of({ on, off }), 'someone');
        await fixture.whenStable();
        return el.querySelector('header sfl-language-menu');
      };
      expect(await flag([], ['FF_PUBLIC_SHELL_LANGUAGE'])).toBeNull();
      expect(await flag(['FF_PUBLIC_SHELL_LANGUAGE'], [])).not.toBeNull();
    },
  );
});

describe('AppComponent: the theme (S10.50)', () => {
  it('a guest has the button in the header, a signed-in person has it in the account menu', () => {
    expect(setup(null).querySelector('sfl-theme-menu')).not.toBeNull();
    const fixture = render(['USER']);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('sfl-theme-menu')).toBeNull();
    el.querySelector<HTMLButtonElement>('.user-menu__trigger')!.click();
    fixture.detectChanges();
    expect(el.querySelector('sfl-user-menu sfl-theme-switch')).not.toBeNull();
  });
});

describe('AppComponent: the footer (S10.174)', () => {
  it('is under every public page and leaves with its flag', async () => {
    const fixture = render(null);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('footer')).not.toBeNull();

    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PUBLIC_SHELL_FOOTER'] }),
      'guest',
    );
    await fixture.whenStable();
    expect(el.querySelector('footer')).toBeNull();
  });
});

describe('AppComponent: the footer waits for the page (S12.3)', () => {
  it('is not seen until the data of a new page came, a filter of the page hides nothing', async () => {
    const fixture = render(null);
    const router = TestBed.inject(Router);
    const waits = () =>
      (fixture.nativeElement as HTMLElement)
        .querySelector('sfl-footer')!
        .classList.contains('waits');
    const app = TestBed.inject(ApplicationRef);
    const tasks = TestBed.inject(PendingTasks);
    router.resetConfig([{ path: '**', children: [] }]);
    expect(waits()).toBe(true);

    let done = tasks.add();
    await router.navigateByUrl('/games');
    fixture.detectChanges();
    expect(waits()).toBe(true);
    done();
    await app.whenStable();
    fixture.detectChanges();
    expect(waits()).toBe(false);

    done = tasks.add();
    await router.navigateByUrl('/games?season=2026');
    fixture.detectChanges();
    expect(waits()).toBe(false);

    await router.navigateByUrl('/players');
    fixture.detectChanges();
    expect(waits()).toBe(true);
    done();
    await app.whenStable();
    fixture.detectChanges();
    expect(waits()).toBe(false);
  });
});

describe('AppComponent: the bell (S10.159)', () => {
  const bell = (roles: string[] | null) =>
    setup(roles).querySelector('header sfl-notification-bell a');

  it('is in the header of a signed-in person, not of a guest', () => {
    expect(bell(['USER'])?.getAttribute('href')).toBe('/notifications');
    expect(bell(null)).toBeNull();
  });
});

describe('AppComponent: the note of an old game (S10.40)', () => {
  const start = async (roles: string[] | null) => {
    sessionStorage.clear();
    const el = setup(roles);
    TestBed.inject(GameNoteStore).start({
      season: 2016,
      number: 3,
      day: '2015-12-19',
      note: 'the text',
      review: '',
    });
    await TestBed.inject(ApplicationRef).whenStable();
    TestBed.tick();
    return el;
  };

  it('an admin has the note at hand on the public pages too', async () => {
    const el = await start(['ADMIN']);
    expect(el.querySelector('header [data-note-button]')).not.toBeNull();
  });

  it('a player and a guest never see it', async () => {
    for (const roles of [['USER'], null]) {
      const el = await start(roles);
      expect(el.querySelector('[data-note-button]')).toBeNull();
      expect(el.querySelector('sfl-floating-note')).toBeNull();
    }
  });
});

describe('AppComponent: the way into the admin', () => {
  it('a moderator sees it: the admin is open to staff, not only to admins', () => {
    const link = adminLink(['MODERATOR']);

    expect(link?.getAttribute('href')).toBe('/admin');
    expect(link?.getAttribute('aria-label')).toBe('Admin dashboard');
    expect(link?.textContent?.trim()).toBe('Admin dashboard');
  });

  it('an admin sees it, with an icon that stays on a phone', () => {
    const link = adminLink(['ADMIN']);

    expect(link).not.toBeNull();
    expect(link?.querySelector('sfl-icon')).not.toBeNull();
  });

  it('a user and a guest do not', () => {
    expect(adminLink(['USER'])).toBeNull();
    expect(adminLink(null)).toBeNull();
  });
});

describe('AppComponent: from the keyboard (S11.11)', () => {
  const press = (el: Element, key: string) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  it('«Skip to content» moves the focus to the content and does not leave the page', () => {
    const el = setup(null);
    document.body.append(el);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    el.querySelector('.skip')!.dispatchEvent(click);
    // With <base href="/"> the browser would open /#main, the home page
    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(el.querySelector('#main'));
    el.remove();
  });

  it('Escape closes the menu of a phone and the focus goes back to its button', async () => {
    const fixture = await renderOldMenu();
    const el = fixture.nativeElement as HTMLElement;
    const burger = el.querySelector<HTMLButtonElement>('.burger')!;
    // Not drawn on a wide screen, so the test page cannot give it the focus itself
    const focus = vi.spyOn(burger, 'focus');
    burger.click();
    fixture.detectChanges();
    expect(burger.getAttribute('aria-expanded')).toBe('true');

    press(el.querySelector('.main-nav a')!, 'Escape');
    fixture.detectChanges();
    expect(burger.getAttribute('aria-expanded')).toBe('false');
    expect(focus).toHaveBeenCalled();
  });

  it('the menu of a phone closes when the focus leaves it', async () => {
    const fixture = await renderOldMenu();
    const el = fixture.nativeElement as HTMLElement;
    const burger = el.querySelector<HTMLButtonElement>('.burger')!;
    burger.click();
    fixture.detectChanges();
    const leave = (to: Element) => {
      el.querySelector('.main-nav')!.dispatchEvent(
        new FocusEvent('focusout', { relatedTarget: to }),
      );
      fixture.detectChanges();
      return burger.getAttribute('aria-expanded');
    };
    expect(leave(el.querySelector('.main-nav a')!)).toBe('true');
    expect(leave(el.querySelector('.side a')!)).toBe('false');
  });
});
