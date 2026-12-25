import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialogComponent } from './confirm-dialog.component';

describe('ConfirmDialogComponent', () => {
  function setup(extra: object = {}) {
    const close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideNoopAnimations(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            title: 'Anonymize Falcon?',
            text: 'The name is erased, the games stay.',
            confirmLabel: 'Anonymize',
            ...extra,
          },
        },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const fixture = TestBed.createComponent(ConfirmDialogComponent);
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, close, fixture };
  }

  it('shows the question and names the action on the button', () => {
    const { el } = setup();
    const buttons = [...el.querySelectorAll('button')].map(b =>
      b.textContent?.trim(),
    );

    expect(el.textContent).toContain('Anonymize Falcon?');
    expect(el.textContent).toContain('the games stay');
    expect(buttons).toEqual(['Cancel', 'Anonymize']);
  });

  it('names the other way out when it is not a cancel (S10.143)', () => {
    const { el } = setup({ cancelLabel: 'Stay and look' });
    const buttons = [...el.querySelectorAll('button')].map(b =>
      b.textContent?.trim(),
    );

    expect(buttons).toEqual(['Stay and look', 'Anonymize']);
  });

  it('closes with true on the action and with false on Cancel', () => {
    const { el, close } = setup();
    const [cancel, confirm] = [
      ...el.querySelectorAll('button'),
    ] as HTMLButtonElement[];

    cancel.click();
    confirm.click();

    expect(close.mock.calls.map(call => call[0])).toEqual([false, true]);
  });

  it('with a reason: the action waits for it and closes with the text', () => {
    const { el, close, fixture } = setup({ reason: { label: 'Reason' } });
    const field = el.querySelector('textarea') as HTMLTextAreaElement;
    const confirm = [...el.querySelectorAll('button')].at(
      -1,
    ) as HTMLButtonElement;

    expect(el.querySelector('label')?.textContent).toContain('Reason');
    expect(confirm.disabled).toBe(true);

    field.value = '  spam in comments ';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(confirm.disabled).toBe(false);

    confirm.click();
    expect(close).toHaveBeenCalledWith('spam in comments');
  });

  it('an optional reason does not hold the action; no words close it with an empty text (S10.32)', () => {
    const { el, close } = setup({
      reason: { label: 'Reason (optional)', optional: true, max: 200 },
    });
    const confirm = [...el.querySelectorAll('button')].at(
      -1,
    ) as HTMLButtonElement;
    expect(el.querySelector('textarea')?.maxLength).toBe(200);
    expect(confirm.disabled).toBe(false);
    confirm.click();
    expect(close).toHaveBeenCalledWith('');
  });
});
