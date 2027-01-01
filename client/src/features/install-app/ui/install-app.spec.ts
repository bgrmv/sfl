import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { InstallStore, type InstallWay } from '../model/install.store';
import { InstallAppComponent } from './install-app';

function render(way: InstallWay | null) {
  const install = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      { provide: InstallStore, useValue: { way: signal(way), install } },
    ],
  });
  const fixture = TestBed.createComponent(InstallAppComponent);
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, install };
}

describe('InstallAppComponent (S10.240)', () => {
  it('a button where the browser installs', () => {
    const { el, install } = render('button');
    el.querySelector('button')!.click();
    expect(install).toHaveBeenCalledOnce();
  });

  it('an iPhone and an Android have words instead of the button', () => {
    const { el } = render('iphone');
    expect(el.textContent).toContain('Add to Home Screen');
    expect(el.querySelector('button')).toBeNull();
    TestBed.resetTestingModule();
    expect(render('android').el.textContent).toContain('Install app');
  });

  it('nothing to install: no empty frame', () => {
    expect(render(null).el.textContent!.trim()).toBe('');
  });
});
