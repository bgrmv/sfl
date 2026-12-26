import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { MoreMenuComponent } from './more-menu';

function setup() {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(MoreMenuComponent);
  fixture.componentRef.setInput('label', 'More actions for game 7');
  fixture.componentRef.setInput('items', [
    { key: 'edit', label: 'Edit', link: ['/admin/wizard', 2027, 7] },
    { key: 'revoke', label: 'Revoke publication', danger: true },
  ]);
  const picked: string[] = [];
  fixture.componentInstance.picked.subscribe(k => picked.push(k));
  fixture.detectChanges();
  document.body.append(fixture.nativeElement);
  const button = (fixture.nativeElement as HTMLElement).querySelector(
    'button',
  )!;
  const items = () => [
    ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ];
  const open = () => {
    button.click();
    fixture.detectChanges();
  };
  return { fixture, button, items, open, picked };
}

describe('sfl-more-menu: the rare and the dangerous actions of a row (S10.197)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('is one named button until it is opened', () => {
    const { button, items, open } = setup();
    expect(button.getAttribute('aria-label')).toBe('More actions for game 7');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(items()).toEqual([]);
    open();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(items().map(i => i.textContent?.trim())).toEqual([
      'Edit',
      'Revoke publication',
    ]);
  });

  it('a link is a link, an action says its key and closes the menu', () => {
    const { fixture, items, open, picked } = setup();
    open();
    expect(items()[0].getAttribute('href')).toBe('/admin/wizard/2027/7');
    items()[1].click();
    fixture.detectChanges();
    expect(picked).toEqual(['revoke']);
    expect(items()).toEqual([]);
  });

  it('Escape closes it and gives the focus back to the button', () => {
    const { fixture, button, items, open } = setup();
    button.focus();
    open();
    const event = new KeyboardEvent('keydown', {
      key: 'Escape',
      keyCode: 27,
      bubbles: true,
    } as KeyboardEventInit);
    items()[0].dispatchEvent(event);
    fixture.detectChanges();
    expect(items()).toEqual([]);
    expect(document.activeElement).toBe(button);
  });
});
