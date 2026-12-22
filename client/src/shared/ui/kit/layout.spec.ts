import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import {
  HeightVarDirective,
  ScrollEdgesDirective,
  scrollEdges,
} from './layout';

describe('scrollEdges: which sides of a box hide more content', () => {
  it('nothing hidden when the content fits', () => {
    expect(
      scrollEdges({ scrollLeft: 0, scrollWidth: 300, clientWidth: 300 }),
    ).toEqual({
      left: false,
      right: false,
    });
  });

  it('at the start only the right side hides more, in the middle both, at the end the left', () => {
    expect(
      scrollEdges({ scrollLeft: 0, scrollWidth: 900, clientWidth: 300 }),
    ).toEqual({
      left: false,
      right: true,
    });
    expect(
      scrollEdges({ scrollLeft: 200, scrollWidth: 900, clientWidth: 300 }),
    ).toEqual({
      left: true,
      right: true,
    });
    expect(
      scrollEdges({ scrollLeft: 600, scrollWidth: 900, clientWidth: 300 }),
    ).toEqual({
      left: true,
      right: false,
    });
  });

  it('a pixel of rounding is not more content', () => {
    expect(
      scrollEdges({ scrollLeft: 599.5, scrollWidth: 900, clientWidth: 300 })
        .right,
    ).toBe(false);
  });
});

@Component({
  imports: [ScrollEdgesDirective, HeightVarDirective],
  template: `
    <div
      sflScrollEdges
      style="width: 100px; overflow: auto"
    >
      <div style="width: 400px; height: 10px"></div>
    </div>
    <div
      sflHeightVar="--test-height"
      style="height: 30px"
    ></div>
  `,
})
class HostComponent {}

describe('the layout directives', () => {
  afterEach(() =>
    document.documentElement.style.removeProperty('--test-height'),
  );

  it('mark the box by the sides it can scroll to', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const box = fixture.nativeElement.querySelector(
      '[sflScrollEdges]',
    ) as HTMLElement;
    Object.defineProperties(box, {
      scrollWidth: { value: 400 },
      clientWidth: { value: 100 },
    });
    box.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(box.classList.contains('edge-right')).toBe(true);
    expect(box.classList.contains('edge-left')).toBe(false);
  });

  it('writes the height of the element to a variable of the page, and takes it back', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector(
      '[sflHeightVar]',
    ) as HTMLElement;
    Object.defineProperty(el, 'offsetHeight', { value: 30 });
    el.dispatchEvent(new Event('sfl-measure'));
    expect(
      document.documentElement.style.getPropertyValue('--test-height'),
    ).toBe('30px');
    fixture.destroy();
    expect(
      document.documentElement.style.getPropertyValue('--test-height'),
    ).toBe('');
  });
});
