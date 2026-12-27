import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Features } from '@sfl/schemas';
import { of, Subject } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { FeatureState } from '@shared/config/feature-state';
import { pageGuard } from './feature.guard';

describe('pageGuard (S8.29)', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: FEATURE_FLAGS,
          useValue: {
            ...FEATURES,
            FF_PUBLIC_PAGE_TAGS: {
              ...FEATURES.FF_PUBLIC_PAGE_TAGS,
              enabled: false,
            },
          },
        },
      ],
    });
    const run = async () =>
      String(
        await TestBed.runInInjectionContext(() =>
          pageGuard('/tags')(null as never, null as never),
        ),
      );
    return { state: TestBed.inject(FeatureState), run };
  }

  it('a page switched off does not exist: the visitor goes home', async () => {
    expect(await setup().run()).toBe('/home');
  });

  it('opens the page the owner switched on for this person', async () => {
    const { state, run } = setup();
    state.follow(of({ on: ['FF_PUBLIC_PAGE_TAGS'], off: [] }), 'admin');

    expect(await run()).toBe('true');
  });

  it('right after the sign-in waits for the flags of the new role', async () => {
    const { state, run } = setup();
    const request = new Subject<Features>();
    state.follow(request, 'admin');
    const result = run();
    request.next({ on: ['FF_PUBLIC_PAGE_TAGS'], off: [] });

    expect(await result).toBe('true');
  });
});
