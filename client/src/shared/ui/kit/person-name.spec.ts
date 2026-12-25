import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { describe, expect, it } from 'vitest';
import { PersonNameComponent } from './person-name';

@Component({
  imports: [PersonNameComponent],
  template: `
    <sfl-person-name
      [name]="name()"
      [nickname]="nickname()"
      [surname]="surname()"
    />
  `,
})
class HostComponent {
  readonly name = signal('Ivan');
  readonly nickname = signal('Vanya');
  readonly surname = signal('Petrov');
}

const render = (set?: (h: HostComponent) => void) => {
  const fixture = TestBed.createComponent(HostComponent);
  set?.(fixture.componentInstance);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const host = el.querySelector('sfl-person-name') as HTMLElement;
  const who = host.querySelector('.who') as HTMLElement;
  const tip = () =>
    host.querySelector('[role="tooltip"]') as HTMLElement | null;
  const act = (event: Event) => {
    host.dispatchEvent(event);
    fixture.detectChanges();
  };
  return { host, who, tip, act };
};

describe('PersonNameComponent (S10.154)', () => {
  it('shows Ivan Petrov, the tooltip says Ivan «Vanya» Petrov with the nickname apart', () => {
    const { who, tip, act } = render();
    expect(who.textContent!.trim()).toBe('Ivan Petrov');
    expect(who.getAttribute('tabindex')).toBe('0');
    expect(tip()).toBeNull();
    act(new Event('mouseenter'));
    expect(tip()!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Ivan «Vanya» Petrov',
    );
    expect(tip()!.querySelector('.nick')!.textContent).toBe('Vanya');
    expect(who.getAttribute('aria-describedby')).toBe(tip()!.id);
  });

  it('hover and focus show it, Escape hides it', () => {
    const { tip, act } = render();
    act(new Event('mouseenter'));
    expect(tip()).not.toBeNull();
    act(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tip()).toBeNull();
    act(new Event('focusin'));
    expect(tip()).not.toBeNull();
  });

  it('a tap pins it, a second tap hides it', () => {
    const { tip, act } = render();
    act(new Event('click'));
    expect(tip()).not.toBeNull();
    act(new Event('click'));
    expect(tip()).toBeNull();
  });

  it('lies in the top layer, over the next rows of a table, and goes when a box scrolls (S10.176)', () => {
    const { tip, act } = render();
    act(new Event('mouseenter'));
    expect(tip()!.getAttribute('popover')).toBe('manual');
    document.body.dispatchEvent(new Event('scroll'));
    act(new Event('mousemove'));
    expect(tip()).toBeNull();
  });

  it('Escape of an open tip goes no further, of a closed one it passes on', () => {
    const { host, act } = render();
    let reached = 0;
    host.parentElement!.addEventListener('keydown', () => reached++);
    act(new Event('mouseenter'));
    act(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(reached).toBe(0);
    act(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(reached).toBe(1);
  });

  it('no nickname or no person: only the text, no tooltip and no tab stop', () => {
    const a = render(h => h.nickname.set(''));
    a.act(new Event('mouseenter'));
    expect(a.tip()).toBeNull();
    expect(a.who.getAttribute('tabindex')).toBeNull();
    const b = render(h => {
      h.name.set('');
      h.surname.set('');
    });
    b.act(new Event('mouseenter'));
    expect(b.tip()).toBeNull();
  });

  it('the flag off: only the text', () => {
    TestBed.overrideProvider(FEATURE_FLAGS, {
      useValue: {
        ...FEATURES,
        FF_DESIGN_PERSON_NAME_TIP: {
          ...FEATURES.FF_DESIGN_PERSON_NAME_TIP,
          enabled: false,
        },
      },
    });
    const { who, tip, act } = render();
    act(new Event('mouseenter'));
    expect(who.textContent!.trim()).toBe('Ivan Petrov');
    expect(tip()).toBeNull();
  });
});
