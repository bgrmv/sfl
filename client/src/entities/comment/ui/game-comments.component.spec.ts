import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CommentDTO } from '@sfl/schemas';
import { PersonDirectory } from '@shared/ui/kit';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CommentsService } from '../api/comments.service';
import { GameCommentsComponent } from './game-comments.component';

const comment = (over: Partial<CommentDTO> = {}): CommentDTO => ({
  id: 'c1',
  gameId: 'g1',
  name: 'Viper',
  text: 'Great game',
  status: 'approved',
  createdAt: '2026-11-15T10:12:00.000Z',
  ...over,
});

function setup(
  list: CommentDTO[],
  create = vi.fn(),
  roles: string[] | null = ['USER'],
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(roles) },
    ],
  });
  TestBed.overrideComponent(GameCommentsComponent, {
    set: {
      providers: [
        {
          provide: CommentsService,
          useValue: { find: vi.fn(() => of(list)), create },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(GameCommentsComponent);
  fixture.componentRef.setInput('gameId', 'g1');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const type = (selector: string, value: string) => {
    const field = el.querySelector(selector) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    // A browser renders after every event
    fixture.detectChanges();
  };
  const submit = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  return { fixture, el, type, submit };
}

describe('GameCommentsComponent', () => {
  it('shows the approved comments and says so when there are none', () => {
    expect(setup([comment()]).el.textContent).toContain('Great game');
    expect(setup([]).el.textContent).toContain('No comments yet.');
  });

  it('the name of an author who is a player has the hint with the nickname (S10.95)', () => {
    TestBed.resetTestingModule();
    const { el, fixture } = setup([
      comment({ name: 'Ivan P.', playerId: 'p1' }),
      comment({ id: 'c2', name: 'Anna Ozola' }),
    ]);
    TestBed.inject(PersonDirectory).learn([
      { id: 'p1', user: { name: 'Ivan', nickname: 'Vanya', initials: 'IP' } },
    ]);
    fixture.detectChanges();
    const names = [...el.querySelectorAll('sfl-person-name')];
    expect(names.map(n => n.textContent?.trim())).toEqual([
      'Ivan P.',
      'Anna Ozola',
    ]);
    names[0].dispatchEvent(new Event('pointerenter'));
    names[1].dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    const tips = [...el.querySelectorAll('[role="tooltip"]')];
    expect(tips.map(t => t.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Ivan «Vanya» P.',
    ]);
  });

  it('the ribbon stands next to the name of an author who died (S8.32)', () => {
    const { el } = setup([comment({ deceased: true }), comment({ id: 'c2' })]);
    expect(el.querySelectorAll('[data-memorial]')).toHaveLength(1);
  });

  it('shows tags and links as plain text, never as markup', () => {
    const { el } = setup([
      comment({ name: '<i>x</i>', text: '<b>bold</b> https://spam.example' }),
    ]);

    expect(el.querySelector('b b')).toBeNull();
    expect(el.querySelector('a')).toBeNull();
    expect(el.textContent).toContain('<b>bold</b> https://spam.example');
  });

  it('a guest reads the comments and is offered to sign in, there is no form (S10.92)', () => {
    const { el } = setup([comment()], vi.fn(), null);

    expect(el.textContent).toContain('Great game');
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('a[href^="/sign-in"]')?.textContent).toContain(
      'Sign in',
    );
  });

  it('sends only the text: the name comes from the profile; clears it and tells that it waits for the review', () => {
    const create = vi.fn(() => of(comment({ status: 'pending' })));
    const { el, type, submit } = setup([], create);

    expect(el.querySelector('input')).toBeNull();
    type('textarea', 'Rematch on Saturday?');
    submit();

    expect(create).toHaveBeenCalledWith({
      gameId: 'g1',
      text: 'Rematch on Saturday?',
    });
    expect((el.querySelector('textarea') as HTMLTextAreaElement).value).toBe(
      '',
    );
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'after the moderator checks it',
    );
  });

  it('shows the reason when the server refuses and keeps the text', () => {
    const create = vi.fn(() =>
      throwError(() => ({
        status: 429,
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many requests',
      })),
    );
    const { el, type, submit } = setup([], create);
    type('textarea', 'Hello again');
    submit();

    expect(el.querySelector('[role="alert"]')).toBeTruthy();
    expect(el.querySelector('[role="status"]')).toBeNull();
    expect((el.querySelector('textarea') as HTMLTextAreaElement).value).toBe(
      'Hello again',
    );
  });

  it('Send opens only for a comment of 2 characters at least (S10.106)', () => {
    const { el, type } = setup([], vi.fn());
    const send = () =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find(
        b => b.type === 'submit',
      )!;

    expect(send().disabled).toBe(true);
    type('textarea', ' a ');
    expect(send().disabled).toBe(true);
    type('textarea', 'Rematch?');
    expect(send().disabled).toBe(false);
  });
});
