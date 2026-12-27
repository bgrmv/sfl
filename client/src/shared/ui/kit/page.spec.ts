import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterLink } from '@angular/router';
import { FeatureState } from '@shared/config/feature-state';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { PageDirective, PageLinkPipe } from './feature';
import { CardComponent } from './primitives';

@Component({
  imports: [CardComponent, PageDirective, PageLinkPipe, RouterLink],
  template: `
    <a
      id="button"
      *sflPage="'/rules'"
      routerLink="/rules"
    >
      Codex
    </a>
    <a
      id="name"
      [routerLink]="['/players', 'p1'] | sflPage"
    >
      Wolf
    </a>
    <sfl-card
      title="Album"
      link="/media"
      linkLabel="All"
    />
  `,
})
class HostComponent {}

describe('a link to a page that may be off (S10.170)', () => {
  async function setup(off: string[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    // After the first drawing: the owner moves the flags of an open page
    TestBed.inject(FeatureState).follow(of({ on: [], off }), 'me');
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('leads there while the page is on', async () => {
    const el = await setup([]);

    expect(el.querySelector('#button')?.getAttribute('href')).toBe('/rules');
    expect(el.querySelector('#name')?.getAttribute('href')).toBe('/players/p1');
    expect(el.querySelector('sfl-card a')?.getAttribute('href')).toBe('/media');
  });

  it('without the page a button is gone and a name is only text', async () => {
    const el = await setup([
      'FF_PUBLIC_PAGE_RULES',
      'FF_PUBLIC_PAGE_PLAYER',
      'FF_PUBLIC_PAGE_MEDIA',
    ]);

    expect(el.querySelector('#button')).toBeNull();
    expect(el.querySelector('#name')?.textContent).toContain('Wolf');
    expect(el.querySelector('#name')?.hasAttribute('href')).toBe(false);
    expect(el.querySelector('sfl-card a')).toBeNull();
  });

  it('a page with an empty content is off too: both its flags are needed', async () => {
    const el = await setup(['FF_PUBLIC_RULES_PAGE']);

    expect(el.querySelector('#button')).toBeNull();
  });
});
