import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NotificationCountsStore } from '@entities/notification';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { GameNoteStore } from '@features/game-note';
import { describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';

function setup(roles: string[] | null) {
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
  return fixture.nativeElement as HTMLElement;
}

const adminLink = (roles: string[] | null) =>
  setup(roles).querySelector<HTMLAnchorElement>('header a.admin-link');

describe('AppComponent: the main menu', () => {
  it('every page of the main menu has a bold icon', () => {
    const links = [...setup(null).querySelectorAll('.main-nav a')];
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      const svg = a.querySelector('sfl-icon svg');
      expect(svg?.innerHTML, a.textContent!).not.toBe('');
      expect(Number(svg?.getAttribute('stroke-width'))).toBeGreaterThan(1.8);
    }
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
