import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TableQuery } from '@shared/lib/table-query';
import { MetricHintComponent } from './metric-hint';
import { FilterBarComponent, SortHeaderComponent } from './table';

const q = () =>
  new TableQuery([
    { key: 'name', label: 'Name', type: 'text' },
    { key: 'goals', label: 'Goals', type: 'number' },
  ]);

@Component({
  imports: [SortHeaderComponent, FilterBarComponent, MetricHintComponent],
  template: `
    <table>
      <thead>
        <tr>
          <th
            sflSortKey="goals"
            [query]="query"
          >
            Goals
            <sfl-metric-hint metric="goals" />
          </th>
        </tr>
      </thead>
    </table>
    <sfl-filter-bar [query]="query" />
  `,
})
class HostComponent {
  query = q();
}

describe('table kit', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    return fixture;
  };

  it('a header click sorts asc, desc and tells it with aria-sort', () => {
    const f = setup();
    const th = f.nativeElement.querySelector('th') as HTMLElement;
    const click = () => {
      th.querySelector<HTMLButtonElement>('button.sort')!.click();
      f.detectChanges();
    };
    expect(th.getAttribute('aria-sort')).toBe('none');
    click();
    expect(th.getAttribute('aria-sort')).toBe('ascending');
    click();
    expect(th.getAttribute('aria-sort')).toBe('descending');
    click();
    expect(th.getAttribute('aria-sort')).toBe('none');
  });

  it('the icon of the metric, the name and the arrow are one label, the icon first', () => {
    const f = setup();
    const head = f.nativeElement.querySelector('th .head') as HTMLElement;
    expect([...head.children].map(c => c.tagName.toLowerCase())).toEqual([
      'sfl-metric-hint',
      'button',
    ]);
    head.querySelector<HTMLButtonElement>('button.sort')!.click();
    f.detectChanges();
    expect(
      head.querySelector('button.sort')!.textContent!.replace(/\s/g, ''),
    ).toBe('Goals▲');
  });

  it('a metric of the column tells its words on hover and focus, with no icon', () => {
    @Component({
      imports: [SortHeaderComponent],
      template: `
        <table>
          <thead>
            <tr>
              <th
                sflSortKey="goals"
                [query]="query"
                metric="ownGoals"
              >
                OG
              </th>
            </tr>
          </thead>
        </table>
      `,
    })
    class MetricHost {
      query = q();
    }
    const f = TestBed.createComponent(MetricHost);
    f.detectChanges();
    const button = f.nativeElement.querySelector(
      'button.sort',
    ) as HTMLButtonElement;
    const tip = f.nativeElement.querySelector(
      '[role="tooltip"]',
    ) as HTMLElement;
    expect(f.nativeElement.querySelector('th sfl-icon')).toBeNull();
    expect(button.getAttribute('aria-describedby')).toBe(tip.id);
    expect(tip.textContent).toContain('Own goals');
    expect(tip.hidden).toBe(true);
    button.dispatchEvent(new Event('mouseenter'));
    f.detectChanges();
    expect(tip.hidden).toBe(false);
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    f.detectChanges();
    expect(tip.hidden).toBe(true);
  });

  it('adds a negative filter as a chip and removes it', () => {
    const f = setup();
    const el = f.nativeElement as HTMLElement;
    const selects = el.querySelectorAll('select');
    (selects[0] as HTMLSelectElement).value = 'name';
    selects[0].dispatchEvent(new Event('change'));
    f.detectChanges();
    const op = el.querySelectorAll('select')[1] as HTMLSelectElement;
    op.value = 'notContains';
    op.dispatchEvent(new Event('change'));
    const input = el.querySelector('input') as HTMLInputElement;
    input.value = 'an';
    input.dispatchEvent(new Event('input'));
    f.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();

    expect(f.componentInstance.query.filters()).toEqual([
      { field: 'name', op: 'notContains', value: 'an' },
    ]);
    expect(el.querySelector('.chip.neg')?.textContent).toContain(
      'does not contain',
    );
    (el.querySelector('.chip button') as HTMLButtonElement).click();
    expect(f.componentInstance.query.filters()).toEqual([]);
  });
});
