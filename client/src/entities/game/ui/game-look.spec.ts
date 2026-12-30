import { TestBed } from '@angular/core/testing';
import type { GameLook } from '@sfl/schemas';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeatureService } from '@shared/ui/kit';
import { GameLookComponent, GameLookLabelComponent } from './game-look';

describe('the look of a game (S10.230)', () => {
  const isOn = vi.fn(() => true);
  beforeEach(() => {
    isOn.mockReturnValue(true);
    TestBed.configureTestingModule({
      providers: [{ provide: FeatureService, useValue: { isOn } }],
    });
  });
  const dress = (look?: GameLook, part: 'all' | 'edges' | 'frame' = 'all') => {
    const f = TestBed.createComponent(GameLookComponent);
    f.componentRef.setInput('look', look);
    f.componentRef.setInput('part', part);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  };
  const label = (look?: GameLook) => {
    const f = TestBed.createComponent(GameLookLabelComponent);
    f.componentRef.setInput('look', look);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  };

  it('the frost is a decoration, the words are in the label', () => {
    const el = dress('new-year');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelectorAll('span')).toHaveLength(2);
    expect(dress('new-year', 'edges').querySelector('.frame')).toBeNull();
    expect(dress('new-year', 'frame').querySelector('.edges')).toBeNull();
    expect(label('new-year').textContent?.trim()).toBe('New Year game');
  });

  it('a plain game, one without a look and a flag that is off draw nothing', () => {
    expect(dress('plain').children).toHaveLength(0);
    expect(dress().children).toHaveLength(0);
    expect(label('plain').textContent?.trim()).toBe('');
    isOn.mockReturnValue(false);
    expect(dress('new-year').children).toHaveLength(0);
    expect(label('new-year').textContent?.trim()).toBe('');
  });
});
