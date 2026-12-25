import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MediaService } from '@entities/media';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { TagsService } from '@entities/tag';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { PlayerBoardPageComponent } from './player-board.page';

function open(error: string | null) {
  const load = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: TagsService, useValue: { list: () => of([]) } },
    ],
  });
  TestBed.overrideComponent(PlayerBoardPageComponent, {
    set: {
      providers: [
        { provide: PlayersService, useValue: {} },
        {
          provide: PlayersStatsStore,
          useValue: {
            loading: signal(false),
            error: signal(error),
            playersEntities: signal([]),
            load,
          },
        },
        { provide: MediaService, useValue: { find: () => of([]) } },
      ],
    },
  });
  const fixture = TestBed.createComponent(PlayerBoardPageComponent);
  fixture.componentRef.setInput('id', 'nobody');
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, load };
}

describe('PlayerBoardPageComponent: no player to show (S8.5)', () => {
  it('an unknown player says not found and leads to the list', () => {
    const { el } = open(null);
    expect(el.textContent).toContain('Player not found');
    expect(el.querySelector('sfl-state a[href="/stats"]')).not.toBeNull();
  });

  it('a failed request is an error with a retry, not a missing player', () => {
    const { el, load } = open('No connection');
    expect(el.textContent).not.toContain('Player not found');
    expect(el.querySelector('sfl-state[data-kind="error"]')).not.toBeNull();

    el.querySelector<HTMLButtonElement>('sfl-state button')!.click();
    expect(load).toHaveBeenCalledOnce();
  });
});
