import {
  APP_BASE_HREF,
  PathLocationStrategy,
  PlatformLocation,
} from '@angular/common';
import { inject, Service } from '@angular/core';

/**
 * Home is the route `/home`, and its address for people and search engines is `/` (S10.232): the
 * browser, the links and the canonical address of the server name one page the same.
 */
@Service()
export class HomeAddressStrategy extends PathLocationStrategy {
  constructor() {
    super(
      inject(PlatformLocation),
      inject(APP_BASE_HREF, { optional: true }) ?? undefined,
    );
  }

  override prepareExternalUrl(internal: string): string {
    return super.prepareExternalUrl(internal.replace(/^\/home(?=[?#]|$)/, '/'));
  }
}
