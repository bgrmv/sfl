import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FeatureState } from '@shared/config/feature-state';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { FeatureDirective } from './feature';

@Component({
  imports: [FeatureDirective],
  template: `
    <input *sflFeature="'FF_PUBLIC_PAGE_TAGS'" />
  `,
})
class HostComponent {}

describe('*sflFeature follows the choice of the owner (S8.29)', () => {
  it('hides and shows the block; a change of another flag keeps what is typed', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    const state = TestBed.inject(FeatureState);
    const input = () =>
      (fixture.nativeElement as HTMLElement).querySelector('input');
    await fixture.whenStable();
    const first = input();
    expect(first).not.toBeNull();

    state.follow(of({ on: [], off: ['FF_PUBLIC_PAGE_GAMES'] }), 'me');
    await fixture.whenStable();
    expect(input()).toBe(first);

    state.follow(of({ on: [], off: ['FF_PUBLIC_PAGE_TAGS'] }), 'me');
    await fixture.whenStable();
    expect(input()).toBeNull();

    state.follow(of({ on: [], off: [] }), 'me');
    await fixture.whenStable();
    expect(input()).not.toBeNull();
  });
});
