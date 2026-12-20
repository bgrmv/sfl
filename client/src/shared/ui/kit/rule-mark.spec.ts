import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  RULE_MARKS,
  RuleMarkComponent,
  RuleNoteComponent,
  type RuleMarkKind,
} from './rule-mark';

function mark(kind: RuleMarkKind) {
  const fixture = TestBed.createComponent(RuleMarkComponent);
  fixture.componentRef.setInput('kind', kind);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

@Component({
  imports: [RuleNoteComponent],
  template: `
    <sfl-rule-note
      kind="question"
      code="M-04"
    >
      Plus-minus of a dual player
    </sfl-rule-note>
  `,
})
class HostComponent {}

describe('sfl-rule-mark', () => {
  it('writes the label of every kind: a decision, a warning, a note', () => {
    expect(mark('question').textContent).toContain('????!!!!!');
    expect(mark('warning').textContent).toContain('WARNING');
    expect(mark('note').textContent).toContain('NOTE');
  });

  it('is told apart by its class, not by colour alone, and explains itself', () => {
    for (const kind of ['question', 'warning', 'note'] as const) {
      const el = mark(kind);
      expect(el.className).toContain(kind);
      expect(el.getAttribute('title')).toBe(RULE_MARKS[kind].hint);
      expect(el.querySelector('.k-visually-hidden')?.textContent).toContain(
        RULE_MARKS[kind].hint,
      );
      expect(el.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    }
  });
});

describe('sfl-rule-note', () => {
  it('is a plate with the mark, the code and the text', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const note = el.querySelector('sfl-rule-note');
    expect(note?.getAttribute('role')).toBe('note');
    expect(note?.className).toContain('question');
    expect(note?.querySelector('sfl-rule-mark')?.textContent).toContain(
      '????!!!!!',
    );
    expect(note?.textContent).toContain('M-04');
    expect(note?.textContent).toContain('Plus-minus of a dual player');
  });
});
