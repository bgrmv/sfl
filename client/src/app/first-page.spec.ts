import type { Routes } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { preloadFirstPage } from './first-page';

describe('the code of the first page is asked at once (S12.3)', () => {
  const load = vi.fn((name: string) => Promise.resolve(name as never));
  const page = (path: string, name = path) => ({
    path,
    loadComponent: () => load(name),
  });
  const routes: Routes = [
    { path: '', pathMatch: 'full', redirectTo: 'home' },
    page('home'),
    {
      path: 'players',
      children: [page('', 'players'), page(':id', 'player')],
    },
    {
      path: 'games',
      children: [
        page('', 'games'),
        { path: 'create', redirectTo: '/admin/wizard' },
        page('details/:season/:number', 'game'),
      ],
    },
    {
      path: 'admin',
      loadComponent: () => load('layout'),
      children: [page('', 'dashboard'), page('wizard')],
    },
    page('**', 'not found'),
  ];
  const asked = (path: string, from = routes) => {
    load.mockClear();
    preloadFirstPage(from, path);
    return load.mock.calls.map(c => c[0]);
  };

  it.each([
    ['/', ['home']],
    ['/home?tab=1#top', ['home']],
    ['/players', ['players']],
    ['/players/42', ['player']],
    ['/games/details/2027/1', ['game']],
    ['/admin/wizard', ['layout', 'wizard']],
  ])('%s', (path, names) => expect(asked(path)).toEqual(names));

  it('loads nothing for an unknown address', () => {
    expect(asked('/nope')).toEqual([]);
    expect(asked('/players/42/more')).toEqual([]);
    expect(asked('/games/create')).toEqual([]);
  });

  it('a file that did not come is not an error: the router asks again', async () => {
    const lost: Routes = [
      { path: 'home', loadComponent: () => Promise.reject(new Error('lost')) },
    ];
    preloadFirstPage(lost, '/home');
    await new Promise(r => setTimeout(r));
  });
});
