import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GamesStore } from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureService } from '@shared/ui/kit';
import { describe, expect, it, vi } from 'vitest';
import { AdminCommentsQueue } from '../model/comments-queue';
import { AdminLayoutComponent } from './admin-layout';

function setup(flagsOn = true) {
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AdminLayoutComponent, {
    set: { providers: [] },
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      ...(flagsOn
        ? []
        : [{ provide: FeatureService, useValue: { isOn: () => false } }]),
      {
        provide: GamesStore,
        useValue: {
          initGamesStore: vi.fn(),
          gamesEntities: signal([]),
        },
      },
      {
        provide: AdminCommentsQueue,
        useValue: { load: vi.fn(), queue: signal([]) },
      },
      {
        provide: AuthService,
        useValue: {
          user: signal({ email: 'admin@example.com' }),
          isAdmin: signal(true),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(AdminLayoutComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('AdminLayoutComponent', () => {
  it('the SFL logo in the sidebar is a link to the public home page', () => {
    const logo = setup().querySelector<HTMLAnchorElement>('.brand a');

    expect(logo).not.toBeNull();
    expect(logo?.getAttribute('href')).toBe('/home');
    expect(logo?.getAttribute('aria-label')).toBe('SFL, home');
    expect(logo?.textContent).toContain('SFL');
  });

  it('keeps the text link to the public site in the footer', () => {
    const link = setup().querySelector<HTMLAnchorElement>('.foot a');

    expect(link?.getAttribute('href')).toBe('/home');
  });

  it('the link to the match wizard has no flag: it is there with every flag off', () => {
    const links = [...setup(false).querySelectorAll('a')].map(a =>
      a.getAttribute('href'),
    );

    expect(links).toContain('/admin/wizard');
    expect(links).not.toContain('/admin/confirm');
  });
});
