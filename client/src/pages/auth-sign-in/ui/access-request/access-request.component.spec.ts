import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AccessRequestService } from '../../api/access-request.service';
import { AccessRequestComponent } from './access-request.component';

function setup(send: ReturnType<typeof vi.fn>) {
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AccessRequestComponent, {
    set: { providers: [{ provide: AccessRequestService, useValue: { send } }] },
  });
  const fixture = TestBed.createComponent(AccessRequestComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const press = (text: string) => {
    [...el.querySelectorAll<HTMLButtonElement>('button')]
      .find(b => b.textContent?.trim() === text)!
      .click();
    fixture.detectChanges();
  };
  const type = (id: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const submit = () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  const fill = () => {
    press('No access yet? Request it');
    type('request-name', 'Ivan');
    type('request-surname', 'Petrov');
    type('request-email', ' Ivan@Gmail.test ');
  };
  return { el, press, type, submit, fill };
}

describe('AccessRequestComponent (S8.26)', () => {
  it('is a button until the person opens the form', () => {
    const { el } = setup(vi.fn());

    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).toContain('No access yet? Request it');
  });

  it('sends the name, the optional nickname and the cleaned address, then thanks', () => {
    const send = vi.fn(() => of({ received: true }));
    const { el, fill, submit } = setup(send);

    fill();
    submit();

    expect(send).toHaveBeenCalledWith({
      name: 'Ivan',
      surname: 'Petrov',
      nickname: null,
      email: 'ivan@gmail.test',
    });
    expect(el.querySelector('[role=status]')?.textContent).toContain(
      'ivan@gmail.test',
    );
  });

  it('says what is wrong before sending', () => {
    const send = vi.fn();
    const { el, press, type, submit } = setup(send);

    press('No access yet? Request it');
    type('request-name', 'Ivan');
    submit();

    expect(send).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')).not.toBeNull();
  });

  it('a flood is answered with a plain sentence', () => {
    const send = vi.fn(() =>
      throwError(() => new HttpErrorResponse({ status: 429 })),
    );
    const { el, fill, submit } = setup(send);

    fill();
    submit();

    expect(el.querySelector('[role=alert]')?.textContent).toContain(
      'Too many attempts',
    );
  });

  it('Send opens once the name, the surname and the address are right (S10.106)', () => {
    const { el, press, type } = setup(vi.fn());
    const send = () =>
      [...el.querySelectorAll<HTMLButtonElement>('button')].find(
        b => b.type === 'submit',
      )!;

    press('No access yet? Request it');
    expect(send().disabled).toBe(true);
    type('request-name', 'Ivan');
    type('request-surname', 'Petrov');
    type('request-email', 'not an address');
    expect(send().disabled).toBe(true);
    type('request-email', 'ivan@gmail.test');
    expect(send().disabled).toBe(false);
  });
});
