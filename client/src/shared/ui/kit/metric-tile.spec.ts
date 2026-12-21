import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  METRIC_TILES,
  MetricTileComponent,
  type MetricTileKind,
} from './metric-tile';

@Component({
  imports: [MetricTileComponent],
  template: `
    <sfl-metric-tile [kind]="kind()" />
  `,
})
class HostComponent {
  readonly kind = input<MetricTileKind>('W');
}

const render = (kind: MetricTileKind) => {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentRef.setInput('kind', kind);
  fixture.detectChanges();
  return fixture.nativeElement.querySelector('sfl-metric-tile') as HTMLElement;
};

describe('MetricTileComponent', () => {
  it('shows the short text, names it for screen readers and in a tooltip', () => {
    const el = render('wl');
    expect(el.querySelector('[aria-hidden="true"]')?.textContent).toBe(
      'Баланс',
    );
    expect(el.querySelector('.k-visually-hidden')?.textContent).toBe('Баланс');
    expect(el.getAttribute('title')).toBe('Баланс');
  });

  it('colours a tile by its meaning through its class', () => {
    expect(render('W').classList).toContain('W');
    expect(render('L').classList).toContain('L');
  });

  it('LR is renamed «Баланс» and says so (owner 2026-12-21)', () => {
    expect(METRIC_TILES.wl.hint).toContain('LR');
    expect(Object.values(METRIC_TILES).map(t => t.text)).toEqual([
      'W',
      'D',
      'L',
      '±',
      'Баланс',
    ]);
  });
});
