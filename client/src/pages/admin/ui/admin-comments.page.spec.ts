import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CommentsService } from '@entities/comment';
import type { CommentInQueueDTO } from '@sfl/schemas';
import { of } from 'rxjs';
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
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(roles) },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: CommentsService, useValue: service },
    ],
  });
  const fixture = TestBed.createComponent(AdminCommentsPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (row: number, label: string) =>
    [...el.querySelectorAll('li')[row].querySelectorAll('button')].find(b =>
      b.textContent?.includes(label),
    ) as HTMLButtonElement;
  return { fixture, el, service, button };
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
});
