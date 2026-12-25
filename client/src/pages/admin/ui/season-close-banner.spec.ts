import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SeasonClosingService } from '../api/season-closing.service';
import { SeasonCloseBannerComponent } from './season-close-banner';

interface Game {
  season: number;
  number: number;
  status: string;
}

function banner({
  pending = 2026 as number | null,
  can = true,
  game = null as Game | null,
} = {}) {
  const overview = vi.fn(() => of({ working: 2027, pending }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SeasonClosingService, useValue: { overview } },
      { provide: AuthService, useValue: { can: () => can } },
    ],
  });
  const fixture = TestBed.createComponent(SeasonCloseBannerComponent);
  fixture.componentRef.setInput('game', game);
  fixture.detectChanges();
  const link = () => {
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('a');
  };
  return { overview, fixture, link };
}

describe('SeasonCloseBannerComponent (S10.140)', () => {
  it('calls to close the season that is over', () => {
    const { link } = banner();
    expect(link()?.textContent).toContain('Close season S25/26');
    expect(link()?.getAttribute('href')).toBe(
      '/admin/season-close?season=2026',
    );
  });

  it('says nothing when no season waits', () => {
    expect(banner({ pending: null }).link()).toBeNull();
  });

  it('is only for those who may close a season', () => {
    const { overview, link } = banner({ can: false });
    expect(link()).toBeNull();
    expect(overview).not.toHaveBeenCalled();
  });

  it('in the wizard: only at the last game of that season', () => {
    const { link, fixture, overview } = banner({
      game: { season: 2026, number: 10, status: 'final' },
    });
    expect(link()).toBeNull();
    expect(overview).not.toHaveBeenCalled();

    // S25/26 has 52 Saturdays
    fixture.componentRef.setInput('game', {
      season: 2026,
      number: 52,
      status: 'draft',
    });
    expect(link()).not.toBeNull();
    // Publishing it asks again: this save may have ended the season
    fixture.componentRef.setInput('game', {
      season: 2026,
      number: 52,
      status: 'final',
    });
    link();
    expect(overview).toHaveBeenCalledTimes(2);
  });
});
