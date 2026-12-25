import { Component, DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PageFocusService } from './page-focus';

@Component({ template: '<a href="#">a link of the page</a>' })
class PageComponent {}

@Component({
  template: `
    <main tabindex="-1">
      <button type="button">In the admin</button>
    </main>
  `,
})
class AdminComponent {}

@Component({
  imports: [RouterOutlet],
  template: `
    <button
      type="button"
      class="menu"
    >
      Menu
    </button>
    <div
      id="main"
      tabindex="-1"
    >
      <router-outlet />
    </div>
  `,
})
class ShellComponent {}

describe('The focus on a new page (S11.11)', () => {
  let el: HTMLElement;
  let router: Router;
  const scrollTo = vi.fn();
  const open = async (url: string) => {
    await router.navigateByUrl(url);
    TestBed.tick();
  };

  beforeEach(async () => {
    vi.stubGlobal('scrollTo', scrollTo);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'games', component: PageComponent },
          { path: 'game', component: PageComponent, data: {} },
          { path: 'admin', component: AdminComponent },
        ]),
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    el = fixture.nativeElement;
    document.body.append(el);
    router = TestBed.inject(Router);
    TestBed.inject(PageFocusService).watch(
      fixture.componentRef.injector.get(DestroyRef),
    );
    await open('/games');
    scrollTo.mockClear();
  });
  afterEach(() => {
    el.remove();
    vi.unstubAllGlobals();
  });

  const linkOfPage = () => el.querySelector<HTMLElement>('#main a')!;

  it('goes to the content when the link that opened it is gone, and the page starts from its top', async () => {
    linkOfPage().focus();
    await open('/game');
    expect(document.activeElement).toBe(el.querySelector('#main'));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('goes to the inner main of the admin, past its menu', async () => {
    linkOfPage().focus();
    await open('/admin');
    expect(document.activeElement).toBe(el.querySelector('#main main'));
  });

  it('stays on a link of the header that is still there', async () => {
    const menu = el.querySelector<HTMLElement>('.menu')!;
    menu.focus();
    await open('/game');
    expect(document.activeElement).toBe(menu);
  });

  it('a change of the query is the same page: neither the focus nor the scroll moves', async () => {
    linkOfPage().focus();
    await open('/games?view=table');
    expect(document.activeElement).toBe(linkOfPage());
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('the first page of a visit takes no focus', () => {
    expect(document.activeElement).toBe(document.body);
  });
});
