import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { PlayersService } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminPlayerPageComponent } from './admin-player.page';

const player = {
  id: 'p1',
  nickname: 'Twin',
  number: 14,
  isCaptain: false,
  note: 'The tall one',
  user: { name: 'Ivan', surname: 'Petrov', birthDate: '1991-03-02' },
};

function setup(roles = ['ADMIN'], answer = true) {
  const service = {
    findOne: vi.fn(() => of(player)),
    patch: vi.fn(() => of(player)),
    anonymize: vi.fn(() => of(player)),
    delete: vi.fn(() => of(null)),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(roles) },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      {
        provide: MatDialog,
        useValue: { open: vi.fn(() => ({ afterClosed: () => of(answer) })) },
      },
    ],
  });
  TestBed.overrideComponent(AdminPlayerPageComponent, {
    set: { providers: [{ provide: PlayersService, useValue: service }] },
  });
  const fixture = TestBed.createComponent(AdminPlayerPageComponent);
  fixture.componentRef.setInput('id', 'p1');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find(
      b => b.textContent?.trim() === text,
    );
  return { el, fixture, service, button };
}

describe('AdminPlayerPageComponent (S10.106)', () => {
  it('shows the profile of the player in the fields, the person apart', () => {
    const { el } = setup();

    const value = (id: string) =>
      (el.querySelector(`#${id}`) as HTMLInputElement).value;
    expect(value('pf-nickname')).toBe('Twin');
    expect(value('pf-number')).toBe('14');
    expect(value('pf-birth')).toBe('1991-03-02');
    expect(value('pf-note')).toBe('The tall one');
    expect(el.textContent).toContain('Ivan Petrov');
    expect(
      [...el.querySelectorAll('a')]
        .find(a => a.textContent?.trim() === 'Public page')
        ?.getAttribute('href'),
    ).toBe('/players/p1');
  });

  it('Save sends every field: an emptied birth date is cleared', () => {
    const { el, fixture, service } = setup();

    const birth = el.querySelector('#pf-birth') as HTMLInputElement;
    birth.value = '';
    birth.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(service.patch).toHaveBeenCalledWith('p1', {
      nickname: 'Twin',
      number: 14,
      note: 'The tall one',
      user: { name: 'Ivan', surname: 'Petrov', birthDate: null },
    });
  });

  it('Anonymize and Delete live in the card, each after a confirmation', () => {
    const { service, button } = setup();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);

    button('Anonymize')!.click();
    expect(service.anonymize).toHaveBeenCalledWith('p1');
    button('Delete')!.click();
    expect(service.delete).toHaveBeenCalledWith('p1');
    expect(navigate).toHaveBeenCalledWith(['/admin/players']);
  });

  it('who may not delete players sees no Anonymize and no Delete', () => {
    const { button } = setup(['EDITOR']);

    expect(button('Anonymize')).toBeUndefined();
    expect(button('Delete')).toBeUndefined();
  });
});
