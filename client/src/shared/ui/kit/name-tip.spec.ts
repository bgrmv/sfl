import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { NameTipComponent } from './name-tip';

@Component({
  imports: [NameTipComponent],
  template: `
    <sfl-name-tip
      [text]="text()"
      [off]="off()"
    >
      <i>AN</i>
    </sfl-name-tip>
  `,
})
class HostComponent {
  readonly text = signal('Anna · № 7');
  readonly off = signal(false);
}

const pointer = (type: string, pointerType = 'mouse') =>
  Object.assign(new Event(type), { pointerType });

const render = () => {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const host = fixture.nativeElement.querySelector(
    'sfl-name-tip',
  ) as HTMLElement;
  const tip = () => host.querySelector('[role="tooltip"]');
  const act = (event: Event, target: EventTarget = host) => {
    target.dispatchEvent(event);
    fixture.detectChanges();
  };
  return { fixture, tip, act };
};

describe('NameTipComponent: the name behind a picture (S10.176)', () => {
  it('hover shows the text over everything, leaving hides it', () => {
    const { tip, act } = render();
    expect(tip()).toBeNull();
    act(pointer('pointerenter'));
    expect(tip()!.textContent!.trim()).toBe('Anna · № 7');
    expect(tip()!.getAttribute('popover')).toBe('manual');
    act(pointer('pointerleave'));
    expect(tip()).toBeNull();
  });

  it('a tap shows it and it stays, a second tap or a tap elsewhere hides it', () => {
    const { tip, act } = render();
    const finger = () => {
      act(pointer('pointerenter', 'touch'));
      act(pointer('pointerleave', 'touch'));
      // The browser makes up a hover after a tap and ends it at once
      act(new Event('mouseenter'));
      act(new Event('click'));
      act(new Event('mouseleave'));
    };
    finger();
    expect(tip()).not.toBeNull();
    finger();
    expect(tip()).toBeNull();
    finger();
    act(pointer('pointerdown', 'touch'), document.body);
    expect(tip()).toBeNull();
  });

  it('Escape or a scroll of any box hides it', () => {
    const { tip, act } = render();
    act(pointer('pointerenter'));
    act(new KeyboardEvent('keydown', { key: 'Escape' }), document);
    expect(tip()).toBeNull();
    act(pointer('pointerleave'));
    act(pointer('pointerenter'));
    expect(tip()).not.toBeNull();
    act(new Event('scroll'), document.body);
    expect(tip()).toBeNull();
  });

  it('switched off, it stays hidden', () => {
    const { fixture, tip, act } = render();
    fixture.componentInstance.off.set(true);
    fixture.detectChanges();
    act(pointer('pointerenter'));
    expect(tip()).toBeNull();
  });
});
