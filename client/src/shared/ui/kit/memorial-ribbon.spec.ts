import { TestBed } from '@angular/core/testing';
import { FEATURE_FLAGS } from '@shared/config/feature-flags';
import { describe, expect, it } from 'vitest';
import { MemorialRibbonComponent } from './memorial-ribbon';

function render() {
  const fixture = TestBed.createComponent(MemorialRibbonComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-memorial-ribbon (S8.32)', () => {
  it('is an image with words for screen readers', () => {
    const mark = render().querySelector('[data-memorial]')!;
    expect(mark.getAttribute('role')).toBe('img');
    expect(mark.getAttribute('aria-label')).toBe('In memory');
    expect(mark.querySelector('svg')).not.toBeNull();
  });

  it('without FF_PUBLIC_MEMORIAL_RIBBON there is no mark at all', () => {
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
    expect(render().querySelector('[data-memorial]')).toBeNull();
  });
});
