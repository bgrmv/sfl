import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { TagDTO } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { TagInputComponent } from './tag-input.component';

const tag = (label: string, media: number) =>
  ({
    id: label,
    label,
    slug: label.toLowerCase(),
    aliases: [],
    counts: { games: 0, players: 0, media },
  }) as unknown as TagDTO;

@Component({
  imports: [TagInputComponent],
  template: `
    <sfl-tag-input
      [known]="known"
      [(labels)]="labels"
    />
  `,
})
class HostComponent {
  readonly known = [tag('comeback', 2), tag('lateWinner', 5), tag('rain', 1)];
  readonly labels = signal<string[]>(['rain']);
}

function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const box = el.querySelector('input')!;
  const type = (text: string) => {
    box.value = text;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const key = (name: string) => {
    box.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, cancelable: true }),
    );
    fixture.detectChanges();
  };
  const options = () =>
    [...el.querySelectorAll('[role=option]')].map(o =>
      o.firstElementChild!.textContent!.trim(),
    );
  const labels = () => fixture.componentInstance.labels();
  return { el, fixture, box, type, key, options, labels };
}

describe('TagInputComponent', () => {
  it('prompts the tags of the league, the most used first, without those put', () => {
    const w = setup();
    expect(w.options()).toEqual([]);
    w.box.dispatchEvent(new Event('focus'));
    w.fixture.detectChanges();
    expect(w.options()).toEqual(['#lateWinner', '#comeback']);
    w.type('win');
    expect(w.options()).toEqual(['#lateWinner', '#win']);
    w.key('ArrowDown');
    expect(w.box.getAttribute('aria-activedescendant')).toBe(
      w.el.querySelector('.active')!.id,
    );
    w.key('Enter');
    expect(w.labels()).toEqual(['rain', 'lateWinner']);
    expect(w.box.value).toBe('');
  });

  it('Enter puts what is typed: a new tag, a known one by any spelling, a list by commas', () => {
    const w = setup();
    w.type('night game');
    w.key('Enter');
    expect(w.labels()).toEqual(['rain', 'nightGame']);
    w.type('COMEBACK');
    w.key('Enter');
    w.type('derby, #Rain, fog');
    w.key('Enter');
    expect(w.labels()).toEqual([
      'rain',
      'nightGame',
      'comeback',
      'derby',
      'fog',
    ]);
  });

  it('a slip offers the known tag; what is not a tag stays in the field with the reason', () => {
    const w = setup();
    w.type('comebak');
    expect(w.options()[0]).toBe('#comeback');
    w.type('дождь');
    w.key('Enter');
    expect(w.el.querySelector('[role=alert]')!.textContent).toContain('дождь');
    expect(w.box.value).toBe('дождь');
    expect(w.labels()).toEqual(['rain']);
  });

  it('a tag is taken off, Escape closes only the list', () => {
    const w = setup();
    w.type('la');
    w.key('Escape');
    expect(w.options()).toEqual([]);
    w.el
      .querySelector<HTMLButtonElement>('[aria-label="Remove the tag rain"]')!
      .click();
    expect(w.labels()).toEqual([]);
  });
});
