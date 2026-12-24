import { TestBed } from '@angular/core/testing';
import { TagsService } from '@entities/tag';
import type { TagDTO } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { TagEditorComponent } from './tag-editor.component';

const tag = (label: string): TagDTO => ({
  id: `id-${label}`,
  label,
  slug: label.toLowerCase(),
  aliases: [],
  description: '',
  counts: { games: 2, players: 0, media: 0 },
});

function setup(
  put = vi.fn((_kind: string, _id: string, labels: string[]) =>
    of(labels.map(tag)),
  ),
  list: () => unknown = () => of([tag('rain'), tag('comeback')]),
) {
  TestBed.configureTestingModule({
    providers: [{ provide: TagsService, useValue: { list, put } }],
  });
  const fixture = TestBed.createComponent(TagEditorComponent);
  fixture.componentRef.setInput('kind', 'games');
  fixture.componentRef.setInput('recordId', 'g1');
  fixture.componentRef.setInput('tagIds', ['id-rain']);
  const changed = vi.fn();
  fixture.componentInstance.changed.subscribe(changed);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (name: string) =>
    [...el.querySelectorAll('button')].find(
      b => b.textContent?.trim() === name || b.ariaLabel === name,
    ) as HTMLButtonElement;
  const click = (name: string) => {
    button(name).click();
    fixture.detectChanges();
  };
  const paste = (text: string) => {
    const box = el.querySelector('textarea')!;
    box.value = text;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    click('Check');
  };
  return { fixture, el, put, changed, button, click, paste };
}

describe('TagEditorComponent', () => {
  it('sorts a pasted list and saves only what is ticked', () => {
    const w = setup();
    w.paste('comeback, late winner, sunset');

    const group = (name: string) =>
      w.el.querySelector(`[data-tags="${name}"]`)?.textContent ?? '';
    expect(group('existing')).toContain('#comeback');
    expect(group('new')).toContain('#lateWinner');
    expect(w.put).not.toHaveBeenCalled();

    const box = w.el.querySelector<HTMLInputElement>(
      '[data-tags="new"] input',
    )!;
    box.click();
    w.fixture.detectChanges();
    w.click('Add 2 tags');

    expect(w.put).toHaveBeenCalledWith('games', 'g1', [
      'rain',
      'comeback',
      'lateWinner',
    ]);
    expect(w.changed).toHaveBeenCalledWith([
      'id-rain',
      'id-comeback',
      'id-lateWinner',
    ]);
    expect(w.el.querySelector('ul')?.textContent).toContain('#lateWinner');
  });

  it('removes a tag at once', () => {
    const w = setup();
    w.click('Remove the tag rain');
    expect(w.put).toHaveBeenCalledWith('games', 'g1', []);
  });

  it('keeps the choice and tells the reason when the save fails', () => {
    const w = setup(
      vi.fn(() =>
        throwError(() => ({
          status: 500,
          code: 'INTERNAL_ERROR',
          message: 'Out of order',
        })),
      ) as never,
    );
    w.paste('comeback');
    w.click('Add 1 tag');
    expect(w.el.querySelector('[role="alert"]')).not.toBeNull();
    expect(w.el.querySelector('[data-tags="existing"]')).not.toBeNull();
    expect(w.changed).not.toHaveBeenCalled();
  });

  it('without the list of the tags nothing can be saved: the tags put would be lost', () => {
    const w = setup(undefined, () =>
      throwError(() => ({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Down',
      })),
    );
    expect(w.button('Check').disabled).toBe(true);
    expect(w.el.querySelector('[role="alert"]')).not.toBeNull();
  });
});
