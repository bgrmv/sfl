import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import {
  FEATURES,
  FEATURE_FLAGS,
  SHOW_DUMMY_MARKERS,
  type FeatureKey,
} from '@shared/config/feature-flags';
import { FormDotsComponent, KIT } from './index';

@Component({
  imports: [...KIT],
  template: `
    <div
      *sflFeature="'FF_HOME_VOTE'"
      id="on"
    >
      vote block
    </div>
    <div
      *sflFeature="'FF_ADMIN_MEDIA'"
      id="off"
    >
      media block
    </div>
    <sfl-card
      flag="FF_HOME_VOTE"
      title="Vote"
    >
      body
    </sfl-card>
    <sfl-card
      id="done"
      state="done"
    />
    <sfl-card
      id="attention"
      state="attention"
    />
    <sfl-form-dots form="WDL" />
    <sfl-bars [bars]="[{ v: 2 }, { v: 4, win: true }]" />
  `,
})
class HostComponent {}

function render(flags: Record<string, unknown>, markers = true) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: FEATURE_FLAGS, useValue: flags },
      { provide: SHOW_DUMMY_MARKERS, useValue: markers },
    ],
  });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('feature flags registry', () => {
  it('every dummy block says what real data it still needs', () => {
    for (const [key, flag] of Object.entries(FEATURES)) {
      if (flag.dummy) {
        expect(flag.needs.length, key).toBeGreaterThan(0);
      }
    }
  });

  it('unit tests run with every block enabled (environment.unit.ts)', () => {
    expect(Object.values(FEATURES).every(flag => flag.enabled)).toBe(true);
  });
});

describe('sflFeature and kit', () => {
  const flags = {
    ...FEATURES,
    FF_ADMIN_MEDIA: { enabled: false, dummy: true, needs: 'x' },
  } as Record<FeatureKey, unknown>;

  it('renders a block only when its flag is enabled', () => {
    const el = render(flags);
    expect(el.querySelector('#on')).not.toBeNull();
    expect(el.querySelector('#off')).toBeNull();
  });

  it('marks a dummy block with a ribbon and its data attribute', () => {
    const el = render(flags);
    expect(el.querySelector('.dummy')?.textContent).toContain('dummy');
    expect(el.querySelector('[data-dummy="FF_HOME_VOTE"]')).not.toBeNull();
  });

  it('hides the ribbon outside dev mode', () => {
    const el = render(flags, false);
    expect(el.querySelector('.dummy')).toBeNull();
  });

  it('shows the form as letters and keeps a text alternative', () => {
    const el = render(flags);
    const dots = el.querySelector('sfl-form-dots') as HTMLElement;
    expect(dots.textContent?.replace(/\s/g, '')).toBe('WDL');
    expect(dots.getAttribute('aria-label')).toBe('Form: Won, Draw, Lost');
  });

  it('marks an injury in the form with its own sign and words (S10.116)', () => {
    const fixture = TestBed.createComponent(FormDotsComponent);
    fixture.componentRef.setInput('form', 'WI');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent?.replace(/\s/g, '')).toBe('W✚');
    expect(el.querySelector('.I')?.getAttribute('title')).toBe(
      'Injured: no half finished',
    );
    expect(el.getAttribute('aria-label')).toBe('Form: Won, Injured');
  });

  it('gives a chart a text alternative', () => {
    const el = render(flags);
    expect(
      el.querySelector('sfl-bars [role="img"]')?.getAttribute('aria-label'),
    ).toBe('Bar chart');
  });
});

describe('sfl-card state', () => {
  it('a done card is marked by the accent, a card waiting for the reader runs a border', () => {
    const el = render(FEATURES);
    const card = (id: string) =>
      el.querySelector(`#${id} .card`) as HTMLElement;
    expect(card('done').classList).toContain('done');
    expect(card('attention').classList).toContain('attention');
    expect(
      el.querySelector('sfl-card:not([id]) .card')?.classList,
    ).not.toContain('attention');
  });

  it('keeps no native tooltip of its title over the whole card', () => {
    const el = render(FEATURES);
    for (const card of el.querySelectorAll('sfl-card')) {
      expect(card.hasAttribute('title')).toBe(false);
    }
  });
});

@Component({
  imports: [...KIT],
  template: `
    <sfl-state
      id="loading"
      kind="loading"
      title="Loading games…"
      [rows]="4"
    />
    <sfl-state
      id="empty"
      icon="games"
      title="No games yet"
      text="They appear once published."
    >
      <button type="button">Go</button>
    </sfl-state>
    <sfl-state
      id="table"
      kind="loading"
      [rows]="2"
      [columns]="['Player:person', 'Date', 'Goals:num']"
    />
    <sfl-state
      id="error"
      kind="error"
      title="Could not load"
    />
  `,
})
class StatesHostComponent {}

describe('sfl-state: loading, empty and error of a block', () => {
  function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(StatesHostComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('loading draws as many skeleton rows as asked and says what loads', () => {
    const el = render();
    const box = el.querySelector('#loading')!;

    expect(box.querySelectorAll('.sk-row')).toHaveLength(4);
    expect(box.querySelector('[role=status]')?.getAttribute('aria-busy')).toBe(
      'true',
    );
    expect(box.textContent).toContain('Loading games…');
  });

  it('a table skeleton has the head and the columns of the table it stands for', () => {
    const el = render();
    const box = el.querySelector('#table')!;

    const head = [...box.querySelectorAll('th')].map(th => th.textContent);
    expect(head).toEqual(['Player', 'Date', 'Goals']);
    expect(box.querySelectorAll('th')[2].classList).toContain('r');
    expect(box.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(box.querySelector('tbody tr td .sk-chip')).not.toBeNull();
    expect(box.querySelector('[role=status]')).not.toBeNull();
  });

  it('empty is a card with an icon, a title, a text and its actions', () => {
    const el = render();
    const box = el.querySelector('#empty')!;

    expect(box.querySelector('sfl-icon')).not.toBeNull();
    expect(box.querySelector('h3')?.textContent).toBe('No games yet');
    expect(box.textContent).toContain('They appear once published.');
    expect(box.querySelector('button')?.textContent).toBe('Go');
  });

  it('error is announced and marked for its tone', () => {
    const el = render();
    const box = el.querySelector('#error')!;

    expect(box.getAttribute('data-kind')).toBe('error');
    expect(box.querySelector('[role=alert]')).not.toBeNull();
  });
});
