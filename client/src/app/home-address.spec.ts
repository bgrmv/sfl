import {
  APP_BASE_HREF,
  Location,
  LocationStrategy,
  PlatformLocation,
} from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { HomeAddressStrategy } from './home-address';

describe('the address of Home (S10.232)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', pathMatch: 'full', redirectTo: 'home' },
          { path: 'home', children: [] },
          { path: 'games', children: [] },
        ]),
        { provide: APP_BASE_HREF, useValue: '/' },
        { provide: LocationStrategy, useExisting: HomeAddressStrategy },
        // provideRouter of a test puts a fake address in its place
        { provide: Location, useClass: Location },
      ],
    });
  });
  const address = () => {
    const { pathname, search } = TestBed.inject(PlatformLocation);
    return pathname + search;
  };

  it('stays `/` when the site opens, and the router still knows the route', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    expect(address()).toBe('/');
    expect(router.url).toBe('/home');
  });

  it('is `/` again after another page, with its query', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/games');
    expect(address()).toBe('/games');
    await router.navigateByUrl('/home?tab=1');
    expect(address()).toBe('/?tab=1');
  });

  it('is in the links; a longer word is another page', () => {
    const strategy = TestBed.inject(LocationStrategy);
    const links = ['/home', '/home#top', '/homes'];
    expect(links.map(to => strategy.prepareExternalUrl(to))).toEqual([
      '/',
      '/#top',
      '/homes',
    ]);
  });
});
