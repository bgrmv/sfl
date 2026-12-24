import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { TagsService } from '@entities/tag';
import type { TagDTO } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminTagsPageComponent } from './admin-tags.page';

const tag = (label: string, games = 0): TagDTO => ({
  id: label,
  label,
  slug: label.toLowerCase(),
  aliases: [],
  description: '',
  counts: { games, players: 0, media: 0 },
});

function setup({ yes = true, update = vi.fn(() => of(tag('x'))) } = {}) {
  const api = {
    list: vi.fn(() => of([tag('comeback', 3), tag('typo')])),
    update,
    delete: vi.fn(() => of(null)),
    merge: vi.fn(() => of(tag('comeback', 3))),
  };
  const open = vi.fn<
    (component: unknown, config: { data: { text: string } }) => unknown
  >(() => ({ afterClosed: () => of(yes) }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: TagsService, useValue: api },
      { provide: MatDialog, useValue: { open } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
    ],
  });
  const fixture = TestBed.createComponent(AdminTagsPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (name: string) => {
    [...el.querySelectorAll('button')]
      .find(
        b =>
          b.getAttribute('aria-label') === name ||
          b.textContent?.trim() === name,
      )!
      .click();
    fixture.detectChanges();
  };
  const type = (id: string, value: string) => {
    const box = el.querySelector<HTMLInputElement>(`#${id}`)!;
    box.value = value;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  return { el, api, open, click, type, fixture };
}

describe('AdminTagsPageComponent', () => {
  it('a delete tells the number of places and is not done without a yes', () => {
    const w = setup({ yes: false });
    w.click('Delete the tag comeback');
    expect(w.open.mock.calls[0][1].data.text).toContain('3 games');
    expect(w.api.delete).not.toHaveBeenCalled();
  });

  it('after a yes the tag is deleted and the list is read again', () => {
    const w = setup();
    w.click('Delete the tag typo');
    expect(w.api.delete).toHaveBeenCalledWith('typo');
    expect(w.api.list).toHaveBeenCalledTimes(2);
  });

  it('a name that is not a tag cannot be saved; a good one is saved in its one form', () => {
    const w = setup();
    w.click('Edit the tag typo');
    w.type('tag-label', 'камбэк');
    const save = () => w.el.querySelector<HTMLButtonElement>('[type=submit]')!;
    expect(save().disabled).toBe(true);

    w.type('tag-label', 'late winner');
    w.type('tag-aliases', 'last minute, final goal');
    expect(save().disabled).toBe(false);
    save().click();
    expect(w.api.update).toHaveBeenCalledWith('typo', {
      label: 'lateWinner',
      aliases: ['lastMinute', 'finalGoal'],
      description: '',
    });
  });

  it('a merge is chosen from the other tags, asked about and done', () => {
    const w = setup();
    w.click('Edit the tag typo');
    const box = w.el.querySelector<HTMLInputElement>('[role=combobox]')!;
    box.focus();
    box.click();
    w.fixture.detectChanges();
    const options = [...w.el.querySelectorAll<HTMLElement>('[role=option]')];
    expect(options.map(o => o.textContent?.trim())).toEqual(['#comeback']);
    options[0].click();
    expect(w.open.mock.calls[0][1].data.text).toContain('#comeback');
    expect(w.api.merge).toHaveBeenCalledWith('typo', 'comeback');
  });

  it('a taken name stays in the form with the reason', () => {
    const w = setup({
      update: vi.fn(() =>
        throwError(() => ({
          status: 409,
          code: 'CONFLICT',
          message: 'Another tag has this name',
        })),
      ) as never,
    });
    w.click('Edit the tag typo');
    w.el.querySelector<HTMLButtonElement>('[type=submit]')!.click();
    w.fixture.detectChanges();
    expect(w.el.querySelector('[role="alert"]')).not.toBeNull();
    expect(w.el.querySelector('#tag-label')).not.toBeNull();
  });
});
