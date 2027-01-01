import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InstallStore } from './install.store';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

function open(
  userAgent: string,
  { app = false, touch = 0, iosApp = false } = {},
) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: app && query === '(display-mode: standalone)',
  }));
  vi.stubGlobal('navigator', {
    userAgent,
    maxTouchPoints: touch,
    standalone: iosApp,
  });
  return TestBed.inject(InstallStore);
}

/** What Chrome sends when the site can be installed. */
function offer(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const prompt = vi.fn(() => Promise.resolve({ outcome }));
  const event = Object.assign(
    new Event('beforeinstallprompt', { cancelable: true }),
    { prompt },
  );
  window.dispatchEvent(event);
  return { event, prompt };
}

describe('How to install the site (S10.240)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a computer that offers nothing gets nothing', () => {
    expect(open(WINDOWS).way()).toBeNull();
    TestBed.resetTestingModule();
    expect(open(MAC).way()).toBeNull();
  });

  it('a phone without an offer gets the words for its own menu', () => {
    expect(open(IPHONE).way()).toBe('iphone');
    TestBed.resetTestingModule();
    expect(open(ANDROID).way()).toBe('android');
  });

  it('an iPad says it is a Mac, its touch screen tells', () => {
    expect(open(MAC, { touch: 5 }).way()).toBe('iphone');
  });

  it('the offer of the browser becomes our button, its own banner does not open', async () => {
    const store = open(ANDROID);
    const { event, prompt } = offer();
    expect(event.defaultPrevented).toBe(true);
    expect(store.way()).toBe('button');

    await store.install();
    expect(prompt).toHaveBeenCalledOnce();
    expect(store.way()).toBeNull();
  });

  it('a refusal: an offer works once, the words stay', async () => {
    const store = open(ANDROID);
    offer('dismissed');
    await store.install();
    expect(store.way()).toBe('android');
  });

  it('installed from the menu of the browser: nothing to offer', () => {
    const store = open(ANDROID);
    offer();
    window.dispatchEvent(new Event('appinstalled'));
    expect(store.way()).toBeNull();
  });

  it('the site is open as an application already', () => {
    expect(open(ANDROID, { app: true }).way()).toBeNull();
    TestBed.resetTestingModule();
    expect(open(IPHONE, { iosApp: true }).way()).toBeNull();
  });
});
