import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { describe, expect, it } from 'vitest';

import { PlayersTableComponent } from './players-table.component';

const TAG = '<img src=x>';

function rowOf(player: object): HTMLElement {
  TestBed.configureTestingModule({
    imports: [PlayersTableComponent],
    providers: [
      {
        provide: PlayersStore,
        useValue: {
          loading: signal(false),
          playersEntities: signal([player]),
        },
      },
      {
        provide: AuthService,
        useValue: { user: signal(null), isAdmin: signal(false) },
      },
    ],
  });
  const fixture = TestBed.createComponent(PlayersTableComponent);
  fixture.detectChanges();
  return fixture.nativeElement.querySelector('tr[mat-row]');
}

describe('PlayersTableComponent', () => {
  it('shows what people typed as text, never as HTML (S13.5)', () => {
    const row = rowOf({
      id: 'a',
      number: TAG,
      displayName: TAG,
      shortName: TAG,
      user: { name: TAG, surname: TAG, nickname: TAG },
    });

    for (const column of ['number', 'name', 'surname', 'nickname']) {
      const cell = row.querySelector(`.mat-column-${column}`)!;
      expect(cell.textContent!.trim(), column).toBe(TAG);
    }
    expect(row.querySelector('img')).toBeNull();
  });

  it('shows a dash for what is missing', () => {
    const row = rowOf({ id: 'a' });

    for (const column of ['number', 'name', 'surname', 'nickname']) {
      const cell = row.querySelector(`.mat-column-${column}`)!;
      expect(cell.textContent!.trim(), column).toBe('—');
    }
  });
});
