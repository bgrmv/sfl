import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import {
  FEATURE_FLAGS,
  FEATURES,
  type FeatureKey,
} from '@shared/config/feature-flags';
import { PlayerChipComponent } from './player-chip.component';

@Component({
  imports: [PlayerChipComponent],
  template: `
    <sfl-player-chip
      id="linked"
      playerId="p1"
      name="Falcon"
      [number]="9"
      [bold]="true"
    >
      <span class="extra">Forward</span>
    </sfl-player-chip>
    <sfl-player-chip
      id="plain"
      name="Wolf"
    />
    <sfl-player-chip
      id="empty"
      name=""
      [number]="0"
    />
    <sfl-player-chip
      id="pictured"
      name="Owl"
      src="https://example.com/x.png"
    />
    <sfl-player-chip
      id="lettered"
      name="Owl"
      letters="IP"
    />
    <sfl-player-chip
      id="gone"
      name="Heron"
      [deceased]="true"
    />
    <sfl-player-chip
      id="bare"
      name="Crane"
      [picture]="false"
      [deceased]="true"
    />
  `,
})
class HostComponent {}

function render(playerPage = true): HTMLElement {
  const flags = {
    ...FEATURES,
    FF_PUBLIC_PAGE_PLAYER: {
      ...FEATURES['FF_PUBLIC_PAGE_PLAYER' as FeatureKey],
      enabled: playerPage,
    },
  };
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: FEATURE_FLAGS, useValue: flags }],
  });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('PlayerChipComponent', () => {
  it('shows initials, a link to the player page, the number and the projected line', () => {
    const el = render().querySelector('#linked') as HTMLElement;
    expect(el.textContent).toContain('FA');
    const link = el.querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/players/p1');
    expect(link.querySelector('b')?.textContent).toBe('Falcon');
    expect(el.textContent).toContain('№ 9');
    expect(el.querySelector('.extra')?.textContent).toBe('Forward');
  });

  it('renders a name without a link when there is no player id', () => {
    const el = render().querySelector('#plain') as HTMLElement;
    expect(el.querySelector('a')).toBeNull();
    expect(el.textContent).toContain('Wolf');
    expect(el.textContent).toContain('WO');
    expect(el.textContent).not.toContain('№');
  });

  it('survives an empty name and a zero number', () => {
    const el = render().querySelector('#empty') as HTMLElement;
    expect(el.textContent).toContain('?');
    expect(el.textContent).not.toContain('№');
  });

  it('shows the picture of the person when there is one (S10.30)', () => {
    const img = render().querySelector('#pictured img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://example.com/x.png');
  });

  it('without a picture shows the letters of the person, not of the nickname (S13.10)', () => {
    const avatar = render().querySelector('#lettered sfl-avatar');
    expect(avatar?.textContent?.trim()).toBe('IP');
  });

  it('gives no link while the player page is switched off (FF_PUBLIC_PAGE_PLAYER)', () => {
    const el = render(false).querySelector('#linked') as HTMLElement;
    expect(el.querySelector('a[href]')).toBeNull();
    expect(el.textContent).toContain('Falcon');
  });

  it('the ribbon of a person who died stands at the picture, without one at the name (S8.32)', () => {
    const fixture = TestBed.configureTestingModule({
      providers: [provideRouter([])],
    }).createComponent(HostComponent);
    fixture.detectChanges();
    const marks = [
      ...fixture.nativeElement.querySelectorAll('[data-memorial]'),
    ] as HTMLElement[];
    expect(marks.map(m => m.closest('sfl-player-chip')!.id)).toEqual([
      'gone',
      'bare',
    ]);
    expect(marks.map(m => !!m.closest('sfl-avatar'))).toEqual([true, false]);
  });
});
