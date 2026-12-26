import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { PlayerClaimsService } from '@entities/player-claim';
import type { PlayerClaim } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminClaimsPageComponent } from './admin-claims.page';

const claim = (id: string, playerId = 'p1'): PlayerClaim => ({
  id,
  status: 'pending',
  message: 'I am number 7',
  reason: null,
  createdAt: '2026-12-17T10:00:00.000Z',
  decidedAt: null,
  player: {
    id: playerId,
    displayName: 'Ivan Petrov',
    nickname: 'Falcon',
    number: 7,
    name: 'Ivan',
    surname: 'Petrov',
  },
  claimant: {
    id: `u-${id}`,
    name: 'Vanya',
    surname: 'P.',
    nickname: null,
    email: 'vanya@gmail.test',
    google: { name: 'Vanya Petrov', email: 'vanya@gmail.test', picture: null },
  },
});

function setup(queue: PlayerClaim[]) {
  const service = {
    queue: vi.fn(() => of(queue)),
    approve: vi.fn(() => of({ ...queue[0], status: 'approved' })),
    reject: vi.fn(() => of({ ...queue[0], status: 'rejected' })),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(['EDITOR']) },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: PlayerClaimsService, useValue: service },
    ],
  });
  const fixture = TestBed.createComponent(AdminClaimsPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (row: number, label: string) =>
    [...el.querySelectorAll('li')[row].querySelectorAll('button')].find(b =>
      b.textContent?.includes(label),
    ) as HTMLButtonElement;
  return { fixture, el, service, button };
}

describe('AdminClaimsPageComponent (S10.91)', () => {
  it('shows the person, what Google says and the player side by side', () => {
    const { el } = setup([claim('a')]);
    const row = el.querySelector('li')!.textContent!;
    expect(row).toContain('Vanya P.');
    expect(row).toContain('Google: Vanya Petrov');
    expect(row).toContain('Falcon');
    expect(row).toContain('Ivan Petrov');
    expect(row).toContain('I am number 7');
  });

  it('approve links and takes every claim on the player out of the queue', () => {
    const { fixture, el, service, button } = setup([
      claim('a'),
      claim('b'),
      claim('c', 'p2'),
    ]);
    button(0, 'Approve').click();
    fixture.detectChanges();
    expect(service.approve).toHaveBeenCalledWith('a');
    expect(el.querySelectorAll('li')).toHaveLength(1);
  });

  it('turning down needs a reason', () => {
    const { fixture, el, service, button } = setup([claim('a')]);
    button(0, 'Reject').click();
    fixture.detectChanges();
    expect(button(0, 'Turn down').disabled).toBe(true);

    const why = el.querySelector<HTMLInputElement>('li input')!;
    why.value = 'Another person';
    why.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button(0, 'Turn down').click();

    expect(service.reject).toHaveBeenCalledWith('a', 'Another person');
  });
});
