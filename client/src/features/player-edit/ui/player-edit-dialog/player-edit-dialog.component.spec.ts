import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { describe, expect, it, vi } from 'vitest';
import { PlayerEditDialogComponent } from './player-edit-dialog.component';

const player = {
  id: 'p1',
  number: 9,
  user: {
    id: 'u1',
    email: 'gerd@sfl.test',
    name: 'Gerd',
    surname: 'M',
    nickname: 'Bomber',
  },
};

function setup(data = player) {
  const close = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideNoopAnimations(),
      { provide: MAT_DIALOG_DATA, useValue: data },
      { provide: MatDialogRef, useValue: { close } },
    ],
  });
  const fixture = TestBed.createComponent(PlayerEditDialogComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const input = (label: string) =>
    [...el.querySelectorAll('mat-form-field')]
      .find(f => f.querySelector('mat-label')?.textContent?.trim() === label)!
      .querySelector('input') as HTMLInputElement;
  const type = async (label: string, value: string) => {
    const i = input(label);
    i.value = value;
    i.dispatchEvent(new Event('input'));
    i.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const ok = async () => {
    (
      el.querySelector('mat-dialog-actions [color=primary]') as HTMLElement
    ).click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  return { fixture, el, close, input, type, ok };
}

describe('PlayerEditDialogComponent (signal forms pilot)', () => {
  it('shows the player in the fields', () => {
    const { input } = setup();
    expect(input('Nickname').value).toBe('Bomber');
    expect(input('Number').value).toBe('9');
    expect(input('Google email').value).toBe('gerd@sfl.test');
  });

  it('closes with the changed values on a valid form', async () => {
    const { type, ok, close } = setup();
    await type('Nickname', ' Striker ');
    await type('Number', '11');
    await ok();

    expect(close).toHaveBeenCalledWith({
      nickname: 'Striker',
      number: 11,
      user: { email: 'gerd@sfl.test', name: 'Gerd', surname: 'M' },
    });
  });

  it('an emptied email closes as null: the address is taken away (S8.19)', async () => {
    const { type, ok, close } = setup();
    await type('Google email', '');
    await ok();

    expect(close).toHaveBeenCalledWith({
      nickname: 'Bomber',
      number: 9,
      user: { email: null, name: 'Gerd', surname: 'M' },
    });
  });

  it('an emptied nickname closes as null: it is not required (S10.218)', async () => {
    const { type, ok, close } = setup();
    await type('Nickname', '');
    await ok();

    expect(close).toHaveBeenCalledWith(
      expect.objectContaining({ nickname: null }),
    );
  });

  it('a bad email and a number out of range show their messages', async () => {
    const { type, ok, close, el } = setup();
    await type('Google email', 'nope');
    await type('Number', '1000');
    await ok();

    expect(close).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Enter a valid email');
    expect(el.textContent).toContain('Number is from 1 to 999');
  });

  it('Mat form field marks an invalid field after it was touched', async () => {
    const { type, el } = setup();
    await type('Number', '1000');

    const field = el.querySelectorAll('mat-form-field')[1];
    expect(field.classList.contains('mat-form-field-invalid')).toBe(true);
  });

  it('Ok is the submit button of the form, so Enter in a field sends it (S3.16)', () => {
    const { el, input } = setup();
    const button = el.querySelector<HTMLButtonElement>(
      'mat-dialog-actions [color=primary]',
    )!;

    expect(button.type).toBe('submit');
    expect(button.form).not.toBeNull();
    expect(button.form).toBe(input('Nickname').form);
  });

  it('every field has the look that keeps its label visible (S3.16)', () => {
    const { el } = setup();
    for (const field of el.querySelectorAll('mat-form-field'))
      expect(field.classList).toContain('mat-form-field-appearance-outline');
  });
});
