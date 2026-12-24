import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { UsageChartComponent, type UsagePoint } from './usage-chart.component';

const at = (minute: number, value: number): UsagePoint => ({
  at: new Date(Date.UTC(2026, 11, 24, 10, minute)).toISOString(),
  values: [value],
});

function setup(points: UsagePoint[]) {
  const fixture = TestBed.createComponent(UsageChartComponent);
  fixture.componentRef.setInput('points', points);
  fixture.componentRef.setInput('label', 'Disk');
  fixture.componentRef.setInput('step', 10);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    el,
    line: () => el.querySelector('path')!.getAttribute('d')!,
  };
}

describe('UsageChartComponent', () => {
  it('says the last, the lowest and the highest value in words', () => {
    const { el } = setup([at(0, 20), at(10, 60), at(20, 30)]);
    expect(el.querySelector('svg')!.getAttribute('aria-label')).toBe(
      'Disk: 30% now, from 20% to 60%',
    );
  });

  it('the line stops where the samples do', () => {
    const { line } = setup([at(0, 20), at(10, 20), at(50, 20)]);
    expect(line().match(/M/g)).toHaveLength(2);
  });

  it('the pointer shows the nearest point', () => {
    const { el, fixture } = setup([at(0, 20), at(10, 60)]);
    const plot = el.querySelector<HTMLElement>('.plot')!;
    plot.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
    plot.dispatchEvent(new MouseEvent('pointermove', { clientX: 90 }));
    fixture.detectChanges();
    expect(el.querySelector('.foot')!.textContent).toContain('60%');
  });

  it('two lines have a legend and one axis up to the highest value', () => {
    const { el, fixture } = setup([]);
    fixture.componentRef.setInput('percent', false);
    fixture.componentRef.setInput('lines', ['In', 'Out']);
    fixture.componentRef.setInput('points', [
      { ...at(0, 0), values: [2048, 0] },
      { ...at(10, 0), values: [4096, 1024] },
    ]);
    fixture.detectChanges();
    expect(el.querySelector('.legend')!.textContent).toContain('Out');
    expect(el.querySelectorAll('path')).toHaveLength(2);
    expect(el.querySelector('svg')!.getAttribute('aria-label')).toContain(
      'In: 4 KB/s now, from 2 KB/s to 4 KB/s',
    );
  });
});
