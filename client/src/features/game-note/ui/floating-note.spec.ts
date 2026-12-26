import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { beforeEach, describe, expect, it } from 'vitest';
import { GameNoteStore } from '../model/game-note.store';
import { FloatingNoteComponent } from './floating-note';
import { GameNoteBarComponent } from './game-note-bar';

@Component({
  selector: 'sfl-host',
  imports: [FloatingNoteComponent, GameNoteBarComponent],
  template: `
    <sfl-game-note-bar />
    @if (store.open()) {
      <sfl-floating-note />
    }
  `,
})
class HostComponent {
  readonly store = inject(GameNoteStore);
}

async function setup(note = 'Reds 5:4\n<b>Blues</b>', review = '') {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(['ADMIN']) },
    ],
  });
  const fixture = TestBed.createComponent(HostComponent);
  document.body.append(fixture.nativeElement);
  const store = TestBed.inject(GameNoteStore);
  store.start({ season: 2016, number: 3, day: '2015-12-19', note, review });
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const press = async (selector: string, key: string) => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
    });
    el.querySelector(selector)!.dispatchEvent(event);
    await fixture.whenStable();
    return event;
  };
  const click = async (selector: string) => {
    el.querySelector<HTMLElement>(selector)!.click();
    await fixture.whenStable();
  };
  return { el, store, press, click, fixture };
}
const docked = () => document.documentElement.hasAttribute('data-note-docked');

describe('The floating note (S10.40)', () => {
  beforeEach(() => sessionStorage.clear());

  it('the bar names the day of the game, the window shows the text as it is', async () => {
    const { el } = await setup();
    expect(el.querySelector('.what')?.textContent).toContain(
      'Processing: game of 19 December 2015',
    );
    expect(el.querySelector('.what a')?.getAttribute('href')).toBe(
      '/admin/wizard/2016/3',
    );
    expect(el.querySelector('.text p')?.textContent).toBe(
      'Reds 5:4\n<b>Blues</b>',
    );
    expect(el.querySelector('.text b')).toBeNull();
  });

  it('shows the round review too, and says when there is no text', async () => {
    const { el, store, fixture } = await setup('', 'A round review');
    expect(el.querySelector('.text')?.textContent).toContain('A round review');
    expect(el.querySelector('.text')?.textContent).not.toContain('no note');
    store.refresh({
      season: 2016,
      number: 3,
      day: '2015-12-19',
      note: '',
      review: '',
    });
    await fixture.whenStable();
    expect(el.querySelector('.text')?.textContent).toContain('no note yet');
  });

  it('in its own place the page makes room for it; moved, minimised or closed it does not', async () => {
    const { press, click, store } = await setup();
    expect(docked()).toBe(true);
    const event = await press('.grip', 'ArrowDown');
    expect(event.defaultPrevented).toBe(true);
    expect(store.place()).not.toBeNull();
    expect(docked()).toBe(false);

    await click('[aria-label="Put the note back on the right"]');
    expect(docked()).toBe(true);
    await press('.text', 'Escape');
    expect(docked()).toBe(false);
    await click('[data-note-restore]');
    expect(docked()).toBe(true);
    await click('[aria-label="Close the note"]');
    expect(docked()).toBe(false);
  });

  it('Escape minimises and keeps the focus in the note, the button opens it again', async () => {
    const { el, press, click, store } = await setup();
    await press('.text', 'Escape');
    expect(store.minimised()).toBe(true);
    expect(el.querySelector('.text')).toBeNull();
    expect(document.activeElement?.hasAttribute('data-note-restore')).toBe(
      true,
    );
    await click('[data-note-restore]');
    expect(document.activeElement?.className).toContain('text');
  });

  it('closing gives the focus to the Note button, which shows the state and opens the text', async () => {
    const { el, click } = await setup();
    const button = el.querySelector<HTMLElement>('[data-note-button]')!;
    expect(button.getAttribute('aria-expanded')).toBe('true');
    await click('[aria-label="Close the note"]');
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('section.note')).toBeNull();
    await click('[data-note-button]');
    expect(document.activeElement?.className).toContain('text');
  });

  it('cannot be moved off the screen', async () => {
    const { el, store, fixture } = await setup();
    store.moveTo({ x: 99999, y: -500 });
    await fixture.whenStable();
    const box = el.querySelector<HTMLElement>('section.note')!;
    expect(parseInt(box.style.left)).toBeLessThan(innerWidth);
    expect(box.style.top).toBe('0px');
  });

  it('Stop processing takes the bar and the note away', async () => {
    const { el, click } = await setup();
    await click('[aria-label="Stop processing"]');
    expect(el.querySelector('.bar')).toBeNull();
    expect(el.querySelector('section.note')).toBeNull();
  });
});
