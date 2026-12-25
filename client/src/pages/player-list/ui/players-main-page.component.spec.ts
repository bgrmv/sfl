import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { PlayersService, PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { PlayersMainPageComponent } from './players-main-page.component';

const PLAYER = {
  id: 'p1',
  nickname: 'Bomber',
  number: 9,
  user: { id: 'u1', email: null, name: 'Gerd', surname: 'M' },
};

async function pageFor(admin: boolean) {
  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      {
        provide: AuthService,
        useValue: { user: signal(null), isAdmin: signal(admin) },
      },
    ],
  });
  TestBed.overrideComponent(PlayersMainPageComponent, {
    remove: { providers: [PlayersService, PlayersStore] },
    add: {
      providers: [
        {
          provide: PlayersStore,
          useValue: {
            loading: signal(false),
            playersEntities: signal([PLAYER]),
            updateOne: vi.fn(),
            deleteOne: vi.fn(),
          },
        },
        { provide: PlayersService, useValue: { getAll: () => of([]) } },
      ],
    },
  });
  const fixture = TestBed.createComponent(PlayersMainPageComponent);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

const EDIT = '[aria-label="Edit the player"]';

describe('PlayersMainPageComponent', () => {
  it('the signed-in admin gets the button that opens the form of a player (S3.16)', async () => {
    expect((await pageFor(true)).querySelector(EDIT)).not.toBeNull();
  });

  it('anyone else reads the table without it', async () => {
    const el = await pageFor(false);
    expect(el.textContent).toContain('Bomber');
    expect(el.querySelector(EDIT)).toBeNull();
  });
});
