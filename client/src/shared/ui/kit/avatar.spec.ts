import { TestBed } from '@angular/core/testing';
import { FEATURE_FLAGS } from '@shared/config/feature-flags';
import { describe, expect, it } from 'vitest';
import { AvatarComponent } from './primitives';

function render(inputs: Record<string, unknown>) {
  const fixture = TestBed.createComponent(AvatarComponent);
  for (const [name, value] of Object.entries({ text: 'JK', ...inputs })) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-avatar: the ribbon of a person who died (S8.32)', () => {
  it.each([
    ['a photo', { src: 'https://example.com/x.png' }],
    ['two letters', {}],
  ])('stands at %s and is named for screen readers', (_, picture) => {
    const el = render({ ...picture, deceased: true });
    const mark = el.querySelector('[data-memorial]')!;
    expect(mark.getAttribute('aria-label')).toBe('In memory');
    expect(mark.closest('[aria-hidden="true"]')).toBeNull();
  });

  it('the letters stay silent, the name is said next to the picture', () => {
    const el = render({ deceased: true });
    const letters = el.querySelector('span[aria-hidden="true"]');
    expect(letters?.textContent?.trim()).toBe('JK');
  });

  it('without it the whole picture is decoration', () => {
    const el = render({});
    expect(el.querySelector('[data-memorial]')).toBeNull();
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('without FF_PUBLIC_MEMORIAL_RIBBON nothing marks the picture', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FEATURE_FLAGS,
          useValue: {
            FF_PUBLIC_MEMORIAL_RIBBON: { enabled: false, dummy: false },
          },
        },
      ],
    });
    const el = render({ deceased: true });
    expect(el.querySelector('[data-memorial]')).toBeNull();
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it.each([
    [28, 18],
    [64, 19],
    [176, 32],
  ])('a picture of %i px carries a ribbon of %i px', (size, ribbon) => {
    const svg = render({ size, deceased: true }).querySelector('svg')!;
    expect(svg.getAttribute('width')).toBe(String(ribbon));
  });
});
