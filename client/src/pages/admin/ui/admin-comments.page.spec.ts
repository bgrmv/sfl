import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CommentsService } from '@entities/comment';
import type { CommentInQueueDTO } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminCommentsPageComponent } from './admin-comments.page';

const comment = (id: string, text = 'Hello'): CommentInQueueDTO => ({
  id,
  gameId: 'g1',
  name: 'Pike',
  text,
  status: 'pending',
  stage: 'moderator',
  flags: [],
  review: [],
  createdAt: '2026-11-15T10:12:00.000Z',
});

function setup(queue: CommentInQueueDTO[], roles: string[] = ['MODERATOR']) {
  const service = {
    queue: vi.fn(() => of(queue)),
    moderate: vi.fn((id: string) => of({ ...comment(id), status: 'approved' })),
    delete: vi.fn(() => of(null)),
  };
  const dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(roles) },
      { provide: MatDialog, useValue: dialog },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: CommentsService, useValue: service },
    ],
  });
  const fixture = TestBed.createComponent(AdminCommentsPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  document.body.append(el);
  const button = (row: number, label: string) =>
    [...el.querySelectorAll('li')[row].querySelectorAll('button')].find(b =>
      b.textContent?.includes(label),
    ) as HTMLButtonElement;
  /** A press from the keyboard: the button has the focus. */
  const press = (row: number, label: string) => {
    const target = button(row, label);
    target.focus();
    target.click();
    fixture.detectChanges();
  };
  return { fixture, el, service, button, dialog, press };
}

describe('AdminCommentsPageComponent', () => {
  it('lists the queue as plain text and says so when it is empty', () => {
    const { el } = setup([comment('a', '<b>x</b> http://spam.example')]);
    expect(el.textContent).toContain('<b>x</b> http://spam.example');
    expect(el.querySelector('li a')).toBeNull();

    expect(setup([]).el.textContent).toContain('The queue is empty');
  });

  it('shows what the automatic check marked, in words (S10.92)', () => {
    const { el } = setup([
      { ...comment('a'), flags: ['link', 'rate'] },
      comment('b'),
    ]);
    const rows = el.querySelectorAll('li');

    expect(rows[0].textContent).toContain('Has a link');
    expect(rows[0].textContent).toContain('Many in a short time');
    expect(rows[1].textContent).toContain('Passed the automatic check');
  });

  it('approve and reject send the verdict and take the comment out of the queue', () => {
    const { fixture, el, service, button } = setup([
      comment('a'),
      comment('b'),
    ]);

    button(0, 'Approve').click();
    fixture.detectChanges();
    expect(service.moderate).toHaveBeenCalledWith('a', { status: 'approved' });
    expect(el.querySelectorAll('li')).toHaveLength(1);

    button(0, 'Reject').click();
    fixture.detectChanges();
    expect(service.moderate).toHaveBeenCalledTimes(1);
    button(0, 'Reject comment').click();
    fixture.detectChanges();
    expect(service.moderate).toHaveBeenLastCalledWith('b', {
      status: 'rejected',
    });
    expect(el.textContent).toContain('The queue is empty');
  });

  it('the reason of a rejection is sent; Cancel sends nothing (S10.92)', () => {
    const { fixture, el, service, button } = setup([comment('a')]);

    button(0, 'Reject').click();
    fixture.detectChanges();
    button(0, 'Cancel').click();
    fixture.detectChanges();
    expect(service.moderate).not.toHaveBeenCalled();

    button(0, 'Reject').click();
    fixture.detectChanges();
    const why = el.querySelector<HTMLInputElement>('li input')!;
    why.value = ' Spam ';
    why.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button(0, 'Reject comment').click();

    expect(service.moderate).toHaveBeenCalledWith('a', {
      status: 'rejected',
      reason: 'Spam',
    });
  });

  it('links the account of the author for those who open accounts', () => {
    const withAuthor = { ...comment('a'), authorId: 'u-1' };
    const link = setup([withAuthor]).el.querySelector('li a');
    expect(link?.getAttribute('href')).toBe('/admin/users/u-1');

    expect(setup([withAuthor], ['USER']).el.querySelector('li a')).toBeNull();
  });

  it('delete removes the comment from the queue', () => {
    const { fixture, el, service, button } = setup([comment('a')]);

    button(0, 'Delete').click();
    fixture.detectChanges();

    expect(service.delete).toHaveBeenCalledWith('a');
    expect(el.querySelectorAll('li')).toHaveLength(0);
  });

  describe('the focus stays at the place of the work (S11.15)', () => {
    const active = () => document.activeElement;

    it('goes to the next comment after Approve and Delete, to the heading of an empty queue', () => {
      const { el, press } = setup([comment('a'), comment('b', 'Second')]);

      press(0, 'Approve');
      expect(active()).toBe(el.querySelector('li'));
      expect(active()?.textContent).toContain('Second');

      press(0, 'Delete');
      expect(active()).toBe(el.querySelector('h2'));
      expect(active()?.textContent).toContain('Waiting for review · 0');
    });

    it('Reject opens the reason with the focus in it, Cancel goes back to Reject', () => {
      const { el, press, button } = setup([comment('a'), comment('b')]);

      press(1, 'Reject');
      expect(active()).toBe(el.querySelector('li input'));

      press(1, 'Cancel');
      expect(active()).toBe(button(1, 'Reject'));

      press(0, 'Reject');
      press(0, 'Reject comment');
      expect(el.querySelectorAll('li')).toHaveLength(1);
      expect(active()).toBe(el.querySelector('li'));
    });

    it('a rejection the server refused keeps the reason and the focus', () => {
      const { el, press, button, service, fixture } = setup([comment('a')]);
      service.moderate.mockReturnValue(throwError(() => new Error('no')));

      press(0, 'Reject');
      const why = el.querySelector<HTMLInputElement>('li input')!;
      why.value = 'Spam';
      why.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      press(0, 'Reject comment');

      expect(el.querySelector<HTMLInputElement>('li input')?.value).toBe(
        'Spam',
      );
      expect(active()).toBe(button(0, 'Reject comment'));
    });
  });
});
