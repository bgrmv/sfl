import { DOCUMENT } from '@angular/common';
import { computed, inject, Service, signal } from '@angular/core';

/** Chrome, Edge and Samsung Internet; not in the types of the DOM. */
interface InstallOffer extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Our button, or the words for the menu of the browser. */
export type InstallWay = 'button' | 'iphone' | 'android';

/**
 * How this browser installs the site (S10.240). It is created before the session is asked
 * (app.config.ts): the offer comes once, soon after the page has loaded.
 */
@Service()
export class InstallStore {
  private readonly window = inject(DOCUMENT).defaultView!;
  private readonly offer = signal<InstallOffer | null>(null);
  private readonly installed = signal(this.opensAsApp());
  private readonly phone = this.phoneOf();

  readonly way = computed((): InstallWay | null => {
    if (this.installed()) return null;
    return this.offer() ? 'button' : this.phone;
  });

  constructor() {
    this.window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      this.offer.set(event as InstallOffer);
    });
    this.window.addEventListener('appinstalled', () =>
      this.installed.set(true),
    );
  }

  async install(): Promise<void> {
    const offer = this.offer();
    if (!offer) return;
    // The browser lets an offer be used once
    this.offer.set(null);
    const { outcome } = await offer.prompt();
    if (outcome === 'accepted') this.installed.set(true);
  }

  private opensAsApp(): boolean {
    const { navigator } = this.window;
    return (
      this.window.matchMedia('(display-mode: standalone)').matches ||
      // Safari of an iPhone
      (navigator as { standalone?: boolean }).standalone === true
    );
  }

  private phoneOf(): 'iphone' | 'android' | null {
    const { userAgent, maxTouchPoints } = this.window.navigator;
    if (/Android/.test(userAgent)) return 'android';
    // An iPad calls itself a Mac; no Mac has a touch screen
    return /iPhone|iPad|iPod/.test(userAgent) ||
      (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
      ? 'iphone'
      : null;
  }
}
