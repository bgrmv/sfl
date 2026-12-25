import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { describe, expect, it } from 'vitest';
import { PlayersMainPageComponent } from './players-main-page.component';

function setup(roles?: string[]) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
    ],
  });
  if (roles) TestBed.inject(AuthService).setUser({ id: 'u1', roles } as never);
  const fixture = TestBed.createComponent(PlayersMainPageComponent);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).querySelector(
    'sfl-player-create-button',
  );
}

describe('PlayersMainPageComponent', () => {
  it('the signed-in admin gets the button of a new player', () => {
    expect(setup(['ADMIN'])).not.toBeNull();
  });

  it('a guest does not', () => {
    expect(setup()).toBeNull();
  });
});
