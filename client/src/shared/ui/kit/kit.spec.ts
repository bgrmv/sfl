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
      *sflFeature="'FF_PUBLIC_HOME_VOTE'"
      id="on"
    >
      vote block
    </div>
    <div
      *sflFeature="'FF_ADMIN_PAGE_MEDIA'"
      id="off"
    >
      media block
    </div>
    <sfl-card
      flag="FF_PUBLIC_HOME_VOTE"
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
    FF_ADMIN_PAGE_MEDIA: { enabled: false, dummy: true, needs: 'x' },
  } as Record<FeatureKey, unknown>;

  it('renders a block only when its flag is enabled', () => {
    const el = render(flags);
    expect(el.querySelector('#on')).not.toBeNull();
    expect(el.querySelector('#off')).toBeNull();
  });

  it('marks a dummy block with a ribbon and its data attribute', () => {
    const el = render(flags);
    expect(el.querySelector('.dummy')?.textContent).toContain('dummy');
    expect(
      el.querySelector('[data-dummy="FF_PUBLIC_HOME_VOTE"]'),
    ).not.toBeNull();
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

  it('marks a game of an injury with a corner cross, whatever the outcome (owner 2026-12-22)', () => {
    const fixture = TestBed.createComponent(FormDotsComponent);
    fixture.componentRef.setInput('form', 'WD');
    fixture.componentRef.setInput('injured', [0]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const [won, draw] = [...el.querySelectorAll<HTMLElement>(':scope > span')];
    expect(won.classList).toContain('hurt');
    expect(won.getAttribute('title')).toBe('Won · injured in a half');
    expect(draw.classList).not.toContain('hurt');
    expect(el.getAttribute('aria-label')).toBe('Form: Won (injured), Draw');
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
    <sfl-state
      id="cards"
      kind="loading"
      layout="cards"
      [rows]="3"
    />
    <sfl-state
      id="grid"
      kind="loading"
      layout="grid"
      [rows]="2"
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
    expect(box.querySelector('h2')?.textContent).toBe('No games yet');
    expect(box.textContent).toContain('They appear once published.');
    expect(box.querySelector('button')?.textContent).toBe('Go');
  });

  it('error is announced and marked for its tone', () => {
    const el = render();
    const box = el.querySelector('#error')!;

    expect(box.getAttribute('data-kind')).toBe('error');
    expect(box.querySelector('[role=alert]')).not.toBeNull();
  });

  it('cards and a calendar grid have skeletons of their own shape (S10.120)', () => {
    const el = render();
    const cards = el.querySelector('#cards')!;
    expect(cards.querySelectorAll('.sk-cards .sk-card')).toHaveLength(3);
    expect(cards.querySelector('.sk-row')).toBeNull();
    expect(cards.querySelector('[role=status]')).not.toBeNull();

    const grid = el.querySelector('#grid')!;
    expect(grid.querySelectorAll('.sk-grid .sk-month')).toHaveLength(2);
    expect(grid.querySelectorAll('.sk-month .sk-cell')).toHaveLength(8);
  });
});

@Component({
  imports: [...KIT],
  template: `
    <sfl-segmented
      label="View"
      [options]="['Table', 'Cards']"
      [icons]="{ Table: 'view-table' }"
      value="Table"
    />
    <button
      sflBtn
      variant="secondary"
      id="secondary"
    >
      Edit
    </button>
    <sfl-ribbon-mark
      id="mark"
      state="confirm"
    />
    <sfl-ribbon-mark
      id="score"
      state="played"
      text="4:1"
      label="Published"
    />
    <sfl-ribbon-legend [states]="['missed', 'played', 'confirm']" />
  `,
})
class ViewsHostComponent {}

describe('views of a list: tabs with icons, the button colours, the states (S10.120)', () => {
  function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ViewsHostComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('an option of a segmented control may have an icon before its words', () => {
    const buttons = [...render().querySelectorAll('sfl-segmented button')];
    expect(buttons[0].querySelector('sfl-icon')).not.toBeNull();
    expect(buttons[0].textContent?.trim()).toBe('Table');
    expect(buttons[1].querySelector('sfl-icon')).toBeNull();
  });

  it('a secondary button has a class of its own', () => {
    expect(render().querySelector('#secondary')?.classList).toContain(
      'k-btn--secondary',
    );
  });

  it('a state mark is a small cell of the ribbon and its words; a score replaces the icon', () => {
    const el = render();
    const mark = el.querySelector('#mark')!;
    expect(mark.querySelector('.sw.confirm svg')).not.toBeNull();
    expect(mark.querySelector('.sw')?.getAttribute('aria-hidden')).toBe('true');
    expect(mark.textContent?.trim()).toBe('Your turn');
    const score = el.querySelector('#score')!;
    expect(score.querySelector('.sw svg')).toBeNull();
    expect(score.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '4:1 Published',
    );
  });

  it('the legend lists the states given in the order of the ribbon', () => {
    expect(
      [...render().querySelectorAll('sfl-ribbon-legend li')].map(li =>
        li.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(['4:1 Played', 'Your turn', 'No record']);
  });
});

@Component({
  imports: [...KIT],
  template: `
    <sfl-state
      id="page"
      title="Nothing here"
    />
    <sfl-card title="Links">
      <sfl-state title="No links" />
    </sfl-card>
    <sfl-card title="Later">
      @if (true) {
        <sfl-state title="No games" />
      }
    </sfl-card>
    <sfl-section title="Records">
      <sfl-state title="No records" />
    </sfl-section>
  `,
})
class HeadingsHostComponent {}

describe('sfl-state: its title follows the heading above it (S11.15)', () => {
  it('h2 on a page, h3 under the title of a card or a section', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HeadingsHostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const levels = [...el.querySelectorAll('h2, h3')].map(
      h => `${h.tagName} ${h.textContent?.trim()}`,
    );
    expect(levels).toEqual([
      'H2 Nothing here',
      'H2 Links',
      'H3 No links',
      'H2 Later',
      'H3 No games',
      'H2 Records',
      'H3 No records',
    ]);
  });
});
