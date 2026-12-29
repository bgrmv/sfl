import { TestBed } from '@angular/core/testing';
import type { MediaDTO } from '@sfl/schemas';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MovingPreviewComponent } from './moving-preview.component';

type See = (entries: { isIntersecting: boolean }[]) => void;

describe('MovingPreviewComponent (S15.22)', () => {
  let views: See[];
  beforeEach(() => {
    views = [];
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(see: See) {
          views.push(see);
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const preview = (id: string) => {
    const fixture = TestBed.createComponent(MovingPreviewComponent);
    fixture.componentRef.setInput('media', { id } as MediaDTO);
    fixture.detectChanges();
    const see = views.at(-1);
    const img = () => {
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).querySelector('img');
    };
    return {
      fixture,
      img,
      see: (isIntersecting: boolean) => see?.([{ isIntersecting }]),
    };
  };

  it('loads nothing until it is seen, plays for five seconds, plays again under the mouse', () => {
    const a = preview('a');
    expect(a.img()).toBeNull();
    a.see(true);
    expect(a.img()!.src).toMatch(/\/media\/a\/motion$/);
    expect(a.img()!.classList).not.toContain('on');
    a.img()!.dispatchEvent(new Event('load'));
    expect(a.img()!.classList).toContain('on');
    vi.advanceTimersByTime(4900);
    expect(a.img()).not.toBeNull();
    vi.advanceTimersByTime(100);
    expect(a.img()).toBeNull();
    a.fixture.nativeElement.dispatchEvent(new Event('mouseenter'));
    expect(a.img()).not.toBeNull();
  });

  it('one plays at a time: the next waits for its turn, one out of view gives it up', () => {
    const [a, b, c] = ['a', 'b', 'c'].map(preview);
    for (const one of [a, b, c]) one.see(true);
    expect([a, b, c].map(x => !!x.img())).toEqual([true, false, false]);
    b.see(false);
    a.img()!.dispatchEvent(new Event('error'));
    expect([a, b, c].map(x => !!x.img())).toEqual([false, false, true]);
    c.fixture.destroy();
    b.see(true);
    expect(b.img()).not.toBeNull();
  });

  it('never moves for who asked for less motion or saves traffic', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(preview('a').img()).toBeNull();
    expect(views).toEqual([]);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('navigator', { connection: { saveData: true } });
    preview('b').fixture.nativeElement.dispatchEvent(new Event('mouseenter'));
    expect(views).toEqual([]);
  });
});
