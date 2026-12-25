import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GamesStore, SeasonStore } from '@entities/game';
import { PlayersStore } from '@entities/player';
import { of } from 'rxjs';
import { expect, it } from 'vitest';
import { AuditService } from '../api/audit.service';
import { AdminCommentsQueue } from '../model/comments-queue';
import { AdminDashboardPageComponent } from './admin-dashboard.page';

it('the numbers of the season name it by both years (S10.97)', () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: GamesStore, useValue: { gamesEntities: signal([]) } },
      { provide: SeasonStore, useValue: { label: signal('S26/27') } },
      { provide: AuditService, useValue: { latest: () => of([]) } },
      {
        provide: AdminCommentsQueue,
        useValue: { queue: signal([]), load: () => undefined },
      },
    ],
  });
  TestBed.overrideComponent(AdminDashboardPageComponent, {
    set: {
      providers: [
        { provide: PlayersStore, useValue: { playersEntities: signal([]) } },
      ],
    },
  });
  const fixture = TestBed.createComponent(AdminDashboardPageComponent);
  fixture.detectChanges();

  const text = (fixture.nativeElement as HTMLElement).textContent;
  expect(text).toContain('Season S26/27');
  expect(text).not.toContain('Season 2027');
});
