import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PlayersService } from '@entities/player';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminNewPlayerPageComponent } from './admin-new-player.page';

function setup(create = vi.fn(() => of([{ id: 'p1' }]))) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.overrideComponent(AdminNewPlayerPageComponent, {
    set: { providers: [{ provide: PlayersService, useValue: { create } }] },
  });
  const navigate = vi
    .spyOn(TestBed.inject(Router), 'navigate')
    .mockResolvedValue(true);
  const fixture = TestBed.createComponent(AdminNewPlayerPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const type = (id: string, value: string) => {
    const input = el.querySelector(`#${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const submit = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  return { el, type, submit, create, navigate };
}

describe('AdminNewPlayerPageComponent (S10.106)', () => {
  it('every field has a label: the player and the person apart', () => {
    const { el } = setup();

    const labels = [...el.querySelectorAll('label')].map(l =>
      l.textContent?.trim(),
    );
    expect(labels).toEqual([
      'Nickname',
      'Number on the shirt',
      'Note',
      'First name',
      'Last name',
      'Date of birth',
    ]);
    for (const input of el.querySelectorAll('input, textarea'))
      expect(el.querySelector(`label[for="${input.id}"]`)).not.toBeNull();
  });

  it('creates the player with the person and opens his card', () => {
    const { type, submit, create, navigate } = setup();

    type('pf-nickname', 'Twin');
    type('pf-number', '14');
    type('pf-name', 'Ivan');
    type('pf-surname', 'Petrov');
    type('pf-birth', '1991-03-02');
    type('pf-note', 'The tall one');
    submit();

    expect(create).toHaveBeenCalledWith({
      nickname: 'Twin',
      number: 14,
      note: 'The tall one',
      user: { name: 'Ivan', surname: 'Petrov', birthDate: '1991-03-02' },
    });
    expect(navigate).toHaveBeenCalledWith(['/admin/players', 'p1']);
  });

  it('a wrong field says why after sending and nothing is created', () => {
    const { el, type, submit, create } = setup();

    expect(el.textContent).not.toContain('The nickname is required');
    type('pf-number', '1000');
    submit();

    expect(create).not.toHaveBeenCalled();
    expect(el.textContent).toContain('The nickname is required');
    expect(el.textContent).toContain('The number is from 1 to 999');
    expect(el.querySelector('#pf-nickname')?.getAttribute('aria-invalid')).toBe(
      'true',
    );
  });

  it('the number has no default and takes digits only, 1 to 999 (Angular validators)', () => {
    const { el, type, submit, create } = setup();

    expect((el.querySelector('#pf-number') as HTMLInputElement).value).toBe('');
    type('pf-nickname', 'Twin');
    for (const wrong of ['7a', '0', '1000', '-5', '1.5']) {
      type('pf-number', wrong);
      submit();
      expect(el.textContent).toContain('The number is from 1 to 999');
    }
    expect(create).not.toHaveBeenCalled();

    type('pf-number', '');
    submit();
    expect(create).toHaveBeenCalledWith({ nickname: 'Twin', user: {} });
  });

  it('a refusal of the server is said', () => {
    const { el, type, submit } = setup(
      vi.fn(() =>
        throwError(() => ({ error: { error: { message: 'Taken' } } })),
      ),
    );

    type('pf-nickname', 'Twin');
    submit();

    expect(el.querySelector('[role=alert]')).not.toBeNull();
  });
});
