import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { NotificationCountsStore } from '@entities/notification';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import type { FeatureKey } from '@shared/config/feature-flags';
import { FeatureState } from '@shared/config/feature-state';
import type { Features } from '@sfl/schemas';
import { type Observable, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';

@Component({ template: '' })
class EmptyPage {}

const dialog = () =>
  document.querySelector<HTMLElement>('mat-dialog-container');
const links = () =>
  [...(dialog()?.querySelectorAll('a') ?? [])].map(a => a.getAttribute('href'));
const button = () => dialog()?.querySelector<HTMLButtonElement>('button');

/** The site opened anew at the address, in the same browser. */
async function open(
  url: string,
  {
    off = [],
    roles = null,
    answer = of({ on: [], off }),
  }: {
    off?: FeatureKey[];
    roles?: string[] | null;
    answer?: Observable<Features>;
  } = {},
) {
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AppComponent, { set: { providers: [] } });
  TestBed.configureTestingModule({
    providers: [
      provideNoopAnimations(),
      provideRouter([{ path: '**', component: EmptyPage }]),
      {
        provide: NotificationCountsStore,
        useValue: { total: () => 0, watch: vi.fn() },
      },
      {
        provide: AuthService,
        useValue: { ...authStub(roles), signOut: vi.fn() },
      },
    ],
  });
  const state = TestBed.inject(FeatureState);
  state.follow(answer, 'guest');
  const fixture = TestBed.createComponent(AppComponent);
  fixture.autoDetectChanges();
  const go = async (to: string) => {
    await TestBed.inject(Router).navigateByUrl(to);
    await settle();
  };
  // `@defer` loads the window when the browser is idle, the dialog closes on a timer
  const settle = async () => {
    for (let i = 0; i < 2; i++) {
      await new Promise(resolve => setTimeout(resolve, 20));
      await vi.dynamicImportSettled();
      await fixture.whenStable();
    }
  };
  await go(url);
  return { go, settle, state, fixture };
}

describe('The welcome window about the beta (S10.173)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('greets a guest and says that the site is a beta', async () => {
    await open('/home');

    expect(dialog()?.textContent).toContain('Welcome to SFL');
    expect(dialog()?.textContent).toContain('beta');
  });

  it('greets a new person who is signed in too', async () => {
    await open('/home', { roles: ['USER'] });
    expect(dialog()).not.toBeNull();
  });

  it('lists the pages of the menu that are on for the person, no others', async () => {
    const { state, settle } = await open('/home', {
      off: ['FF_PUBLIC_PAGE_TAGS', 'FF_PUBLIC_PAGE_COMPARE'],
    });
    expect(links()).toContain('/games');
    expect(links()).toContain('/stats');
    expect(links()).not.toContain('/tags');
    expect(links()).not.toContain('/compare');
    // The person is already on the site: Home is not news
    expect(links()).not.toContain('/home');

    state.follow(of({ on: [], off: ['FF_PUBLIC_PAGE_STATS'] }), 'guest');
    await settle();
    expect(links()).not.toContain('/stats');
    expect(links()).toContain('/tags');
  });

  it('comes once: after the button it does not come back on the next visit', async () => {
    const { settle } = await open('/home');
    button()?.click();
    await settle();
    expect(dialog()).toBeNull();

    await open('/games');
    expect(dialog()).toBeNull();
  });

  it('a link of the list opens the page and closes the window for good', async () => {
    const { settle } = await open('/home');
    dialog()?.querySelector<HTMLAnchorElement>('a[href="/stats"]')?.click();
    await settle();

    expect(TestBed.inject(Router).url).toBe('/stats');
    expect(dialog()).toBeNull();
    await open('/home');
    expect(dialog()).toBeNull();
  });

  it('does not interrupt a sign-in or the admin, it waits for the next page', async () => {
    for (const url of [
      '/sign-in',
      '/register',
      '/connect/abc',
      '/admin/games',
    ]) {
      await open(url, { roles: ['ADMIN'] });
      expect(dialog(), url).toBeNull();
    }
    const { go } = await open('/sign-in?next=1');
    await go('/home');
    expect(dialog()).not.toBeNull();
  });

  it('waits for the choice of the owner and obeys it', async () => {
    await open('/home', { off: ['FF_PUBLIC_SHELL_BETA_WELCOME'] });
    expect(dialog()).toBeNull();

    // The answer of the server is on its way: nothing flashes
    const answer = new Subject<Features>();
    const { settle } = await open('/home', { answer });
    expect(dialog()).toBeNull();
    answer.next({ on: [], off: [] });
    await settle();
    expect(dialog()).not.toBeNull();
  });

  it('without a page to show the list is not there', async () => {
    const { state, settle } = await open('/home');
    state.follow(
      of({
        on: [],
        off: Object.keys(state.flags()).filter(
          k => k !== 'FF_PUBLIC_SHELL_BETA_WELCOME',
        ),
      }),
      'guest',
    );
    await settle();
    expect(dialog()?.textContent).toContain('Welcome to SFL');
    expect(dialog()?.textContent).not.toContain('Available now');
  });
});
