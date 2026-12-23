import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { GameStageComponent } from './game-stage';

function render(inputs: Record<string, unknown>) {
  const fixture = TestBed.createComponent(GameStageComponent);
  for (const [k, v] of Object.entries(inputs))
    fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-game-stage (S10.145)', () => {
  it('shows the icon and the word of the stage, never the colour alone', () => {
    const el = render({ stage: 'review', detail: '1 of 2' });
    expect(el.querySelector('[data-stage="review"]')).not.toBeNull();
    expect(el.querySelector('sfl-icon')).not.toBeNull();
    expect(el.textContent).toContain('On review');
    expect(el.textContent).toContain('1 of 2');
  });

  it('adds the mark of the signed-in person beside it', () => {
    expect(render({ stage: 'draft', mine: 'finish' }).textContent).toContain(
      'To finish',
    );
    expect(render({ stage: 'review', mine: 'turn' }).textContent).toContain(
      'Your turn',
    );
    expect(
      render({ stage: 'published' }).querySelector('[data-mine]'),
    ).toBeNull();
  });
});
