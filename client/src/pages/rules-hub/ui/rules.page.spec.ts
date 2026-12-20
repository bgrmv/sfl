import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { CODEX } from '../model/codex';
import { RulesPageComponent } from './rules.page';

function render() {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(RulesPageComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

const text = (el: Element | null) => el?.textContent?.trim() ?? '';

describe('RulesPageComponent (Codex)', () => {
  it('shows the twelve sections of the codex S26/27, in Russian', () => {
    const { el } = render();
    expect(el.querySelectorAll('[data-section]')).toHaveLength(12);
    expect(el.querySelector('[lang="ru"]')).not.toBeNull();
    expect(text(el.querySelector('[data-rule="4.2"]'))).toContain(
      'Гол, забитый головой, — 2 гола.',
    );
    expect(text(el)).toContain('Два капитана. Одна лига. Общие правила.');
  });

  it('numbers every rule once, the situations of section 10 included', () => {
    const numbers = CODEX.flatMap(s =>
      s.blocks.flatMap(b => b.items.map(i => i.no)),
    );
    expect(new Set(numbers).size).toBe(numbers.length);
    const ten = numbers.filter(n => n.startsWith('10.'));
    expect(ten).toEqual(Array.from({ length: 12 }, (_, i) => `10.${i + 1}`));
  });

  it('finds the rules by a word and says when nothing is found', () => {
    const { fixture, el } = render();
    const input = el.querySelector(
      '[data-testid="codex-search"]',
    ) as HTMLInputElement;
    input.value = 'пенальти';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const sections = [...el.querySelectorAll('[data-section]')].map(s =>
      s.getAttribute('data-section'),
    );
    expect(sections).toEqual(['7', '8']);

    input.value = 'зззз';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="codex-empty"]')).not.toBeNull();
  });

  it('keeps the contents as a card of its own, the sticky one', () => {
    const { el } = render();
    const card = el.querySelector('[data-testid="codex-contents"]');
    expect(card?.classList).toContain('toc-card');
    expect(card?.querySelectorAll('button.toc')).toHaveLength(12);
  });

  it('is a tab of the section «Rules»', () => {
    const { el } = render();
    const tabs = [...el.querySelectorAll('nav[aria-label="Rules"] a')].map(
      text,
    );
    expect(tabs).toEqual(['How points work', 'Codex', 'Symbols']);
  });
});
