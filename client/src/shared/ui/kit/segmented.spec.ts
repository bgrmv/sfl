import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SegmentedComponent } from './primitives';

function setup(value: string) {
  const fixture = TestBed.createComponent(SegmentedComponent);
  fixture.componentRef.setInput('options', ['Light', 'Dark', 'Auto']);
  fixture.componentRef.setInput('value', value);
  const picked: string[] = [];
  fixture.componentInstance.changed.subscribe(v => picked.push(v));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  document.body.append(el);
  const radios = [...el.querySelectorAll<HTMLElement>('[role="radio"]')];
  const key = (from: number, k: string) => {
    const e = new KeyboardEvent('keydown', {
      key: k,
      bubbles: true,
      cancelable: true,
    });
    radios[from].dispatchEvent(e);
    return e;
  };
  return { el, radios, key, picked };
}

describe('sfl-segmented from the keyboard: a radio group (WAI-ARIA APG, S11.11)', () => {
  it('Tab stops once, on the chosen option', () => {
    const stops = (value: string) =>
      setup(value).radios.map(r => r.getAttribute('tabindex'));
    expect(stops('Dark')).toEqual(['-1', '0', '-1']);
    // Nothing is chosen: the first one, or the group is out of reach
    expect(stops('')).toEqual(['0', '-1', '-1']);
  });

  it('the arrows move the focus and the choice, round the ends', () => {
    const { radios, key, picked } = setup('Dark');
    expect(key(1, 'ArrowRight').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(radios[2]);
    key(2, 'ArrowDown');
    expect(document.activeElement).toBe(radios[0]);
    key(0, 'ArrowLeft');
    expect(document.activeElement).toBe(radios[2]);
    key(2, 'ArrowUp');
    expect(picked).toEqual(['Auto', 'Light', 'Auto', 'Dark']);
  });

  it('leaves the other keys to the page', () => {
    const { key, picked } = setup('Dark');
    expect(key(1, 'a').defaultPrevented).toBe(false);
    expect(picked).toEqual([]);
  });
});
