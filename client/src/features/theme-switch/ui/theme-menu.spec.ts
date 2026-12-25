import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { ThemeMenuComponent } from './theme-menu';

describe('The theme in the header (S10.50)', () => {
  beforeEach(() => vi.stubGlobal('matchMedia', () => new EventTarget()));
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset['theme'];
  });

  function setup() {
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: authStub(null) }],
    });
    const fixture = TestBed.createComponent(ThemeMenuComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      el,
      trigger: el.querySelector<HTMLButtonElement>('button[aria-expanded]')!,
      option: (text: string) =>
        [...el.querySelectorAll<HTMLElement>('[role="radio"]')].find(
          b => b.textContent?.trim() === text,
        ),
      act: (fn: () => void) => {
        fn();
        TestBed.tick();
        fixture.detectChanges();
      },
    };
  }

  it('says the theme in its name and opens three choices', () => {
    const { el, trigger, option, act } = setup();
    expect(trigger.getAttribute('aria-label')).toBe('Theme: Dark');
    expect(el.querySelector('[role="radiogroup"]')).toBeNull();
    act(() => trigger.click());
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(option('Dark')?.getAttribute('aria-checked')).toBe('true');
    expect(option('Light')).toBeDefined();
    expect(option('Auto')).toBeDefined();
  });

  it('a choice changes the page; Escape closes and the focus goes back', () => {
    const { el, trigger, option, act } = setup();
    document.body.append(el);
    act(() => trigger.click());
    act(() => option('Light')!.click());
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(trigger.getAttribute('aria-label')).toBe('Theme: Light');
    act(() =>
      option('Light')!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      ),
    );
    expect(el.querySelector('[role="radiogroup"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    el.remove();
  });

  it('closes when the focus leaves it (S11.11)', () => {
    const { el, trigger, option, act } = setup();
    act(() => trigger.click());
    const leave = (to: Element) =>
      act(() =>
        trigger.dispatchEvent(
          new FocusEvent('focusout', { relatedTarget: to, bubbles: true }),
        ),
      );
    leave(option('Light')!);
    expect(el.querySelector('[role="radiogroup"]')).not.toBeNull();
    leave(document.body);
    expect(el.querySelector('[role="radiogroup"]')).toBeNull();
  });
});
