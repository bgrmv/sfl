import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { describe, expect, it, vi } from 'vitest';
import { ADMIN_NAMES, PersonDirectory } from './person-directory';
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

/** A player by the id, on its own and as a link. */
@Component({
  selector: 'sfl-player-names',
  imports: [PersonNameComponent],
  template: `
    <p>
      <sfl-person-name
        of="p1"
        text="Ivan P."
      />
    </p>
    <a href="#p1">
      <sfl-person-name
        of="p1"
        text="Ivan P."
      />
    </a>
  `,
})
class PlayerComponent {}

@Component({
  imports: [PlayerComponent],
  providers: [ADMIN_NAMES],
  template: `
    <sfl-player-names />
  `,
})
class AdminComponent {}

const words = (el: Element | null) =>
  el?.textContent?.replace(/\s+/g, ' ').trim();

const parts = (host: HTMLElement, detect: () => void) => {
  const who = host.querySelector('.who') as HTMLElement;
  const tip = () =>
    host.querySelector('[role="tooltip"]') as HTMLElement | null;
  const act = (event: Event, on: HTMLElement = host) => {
    on.dispatchEvent(event);
    detect();
  };
  return { host, who, tip, act };
};

const render = (set?: (h: HostComponent) => void) => {
  const fixture = TestBed.createComponent(HostComponent);
  set?.(fixture.componentInstance);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return parts(el.querySelector('sfl-person-name') as HTMLElement, () =>
    fixture.detectChanges(),
  );
};

const player = (user: object, view: 'site' | 'admin' = 'site') => {
  TestBed.inject(PersonDirectory).learn([{ id: 'p1', user }]);
  const fixture =
    view === 'site'
      ? TestBed.createComponent(PlayerComponent)
      : TestBed.createComponent(AdminComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const [alone, linked] = [
    ...el.querySelectorAll<HTMLElement>('sfl-person-name'),
  ].map(host => parts(host, () => fixture.detectChanges()));
  return { el, alone, linked, link: el.querySelector('a')! };
};

const hover = (pointerType = 'mouse') =>
  Object.assign(new Event('pointerenter'), { pointerType });

describe('PersonNameComponent (S10.154, S10.95)', () => {
  it('shows Ivan Petrov, the tooltip says Ivan «Vanya» Petrov with the nickname apart', () => {
    const { who, tip, act } = render();
    expect(who.textContent!.trim()).toBe('Ivan Petrov');
    expect(who.getAttribute('tabindex')).toBe('0');
    expect(tip()).toBeNull();
    act(hover());
    expect(words(tip())).toBe('Ivan «Vanya» Petrov');
    expect(tip()!.querySelector('.nick')!.textContent).toBe('Vanya');
    expect(who.getAttribute('aria-describedby')).toBe(tip()!.id);
  });

  it('hover and focus show it, Escape hides it', () => {
    const { tip, act } = render();
    act(hover());
    expect(tip()).not.toBeNull();
    act(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tip()).toBeNull();
    act(new Event('focusin'));
    expect(tip()).not.toBeNull();
  });

  it('a tap pins it, a second tap hides it; the hover of a finger is not one', () => {
    const { tip, act } = render();
    act(hover('touch'));
    expect(tip()).toBeNull();
    act(new Event('click'));
    expect(tip()).not.toBeNull();
    act(new Event('click'));
    expect(tip()).toBeNull();
  });

  it('lies in the top layer, over the next rows of a table, and goes when a box scrolls (S10.176)', () => {
    const { tip, act } = render();
    act(hover());
    expect(tip()!.getAttribute('popover')).toBe('manual');
    document.body.dispatchEvent(new Event('scroll'));
    act(new Event('mousemove'));
    expect(tip()).toBeNull();
  });

  it('Escape of an open tip goes no further, of a closed one it passes on', () => {
    const { host, act } = render();
    let reached = 0;
    host.parentElement!.addEventListener('keydown', () => reached++);
    act(hover());
    act(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(reached).toBe(0);
    act(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(reached).toBe(1);
  });

  it('no nickname, or one that repeats the name: no tooltip, no dotted line, no tab stop (S10.244)', () => {
    for (const nickname of ['', 'Ivan Petrov']) {
      const { tip, act, who } = render(h => h.nickname.set(nickname));
      act(hover());
      expect(tip()).toBeNull();
      expect(who.classList).not.toContain('has-tip');
      expect(who.getAttribute('tabindex')).toBeNull();
    }
  });

  it('the page shows a letter, the hint knows the surname: the tooltip stays (S10.244)', () => {
    const { alone } = player({ name: 'Ivan', surname: 'Petrov' });
    alone.act(hover());
    expect(words(alone.tip())).toBe('Ivan Petrov');
  });

  it('nothing more to say: only the text, no tooltip and no tab stop', () => {
    const { tip, act, who } = render(h => {
      h.nickname.set('');
      h.surname.set('');
    });
    act(hover());
    expect(tip()).toBeNull();
    expect(who.getAttribute('tabindex')).toBeNull();
    expect(who.classList).not.toContain('has-tip');
  });

  it('a player by the id: name, nickname and the open surname, for everybody (S10.168)', () => {
    const { alone } = player({
      name: 'Ivan',
      surname: 'Petrov',
      nickname: 'Vanya',
    });
    alone.act(hover());
    expect(words(alone.tip())).toBe('Ivan «Vanya» Petrov');
  });

  it('a hidden surname is one letter outside the admin area, even when it came to the staff', () => {
    const { alone } = player({
      name: 'Ivan',
      surname: 'Petrov',
      surnameHidden: true,
      nickname: 'Vanya',
    });
    alone.act(hover());
    expect(words(alone.tip())).toBe('Ivan «Vanya» P.');
  });

  it('a hidden nickname is not in the hint outside the admin area, even when it came to the staff (S10.218)', () => {
    const user = {
      name: 'Ivan',
      surname: 'Petrov',
      nickname: 'Vanya',
      nicknameHidden: true,
    };
    const site = player(user).alone;
    site.act(hover());
    expect(words(site.tip())).toBe('Ivan Petrov');
    const admin = player(user, 'admin').alone;
    admin.act(hover());
    expect(words(admin.tip())).toBe('Ivan «Vanya» Petrov');
  });

  it('a surname the server kept back is known by its letter', () => {
    const { alone } = player({
      name: 'Ivan',
      nickname: 'Vanya',
      initials: 'IP',
    });
    alone.act(hover());
    expect(words(alone.tip())).toBe('Ivan «Vanya» P.');
  });

  it('the admin area says a hidden surname whole', () => {
    const { alone } = player(
      {
        name: 'Ivan',
        surname: 'Petrov',
        surnameHidden: true,
        nickname: 'Petrov',
      },
      'admin',
    );
    alone.act(hover());
    expect(words(alone.tip())).toBe('Ivan Petrov');
  });

  it('inside a link: no tab stop of its own, the focus of the link shows the hint, a tap follows it', () => {
    const { linked, link } = player({ name: 'Ivan', surname: 'Petrov' });
    expect(linked.who.getAttribute('tabindex')).toBeNull();
    vi.spyOn(link, 'matches').mockImplementation(s => s !== ':focus-within');
    linked.act(new Event('focus'), link);
    expect(linked.tip()).not.toBeNull();
    expect(link.getAttribute('aria-describedby')).toBe(linked.tip()!.id);
    linked.act(new Event('blur'), link);
    expect(linked.tip()).toBeNull();
    expect(link.getAttribute('aria-describedby')).toBeNull();
    linked.act(new Event('click'));
    expect(linked.tip()).toBeNull();
  });

  it('a player nobody has loaded is only the text', () => {
    const fixture = TestBed.createComponent(PlayerComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(words(el.querySelector('p'))).toBe('Ivan P.');
    expect(el.querySelector('.has-tip')).toBeNull();
  });

  it('the flag off: only the text', () => {
    TestBed.overrideProvider(FEATURE_FLAGS, {
      useValue: {
        ...FEATURES,
        FF_PUBLIC_DESIGN_PERSON_NAME_TIP: {
          ...FEATURES.FF_PUBLIC_DESIGN_PERSON_NAME_TIP,
          enabled: false,
        },
      },
    });
    const { who, tip, act } = render();
    act(hover());
    expect(who.textContent!.trim()).toBe('Ivan Petrov');
    expect(tip()).toBeNull();
  });
});
