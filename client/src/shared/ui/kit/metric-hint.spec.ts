import { TestBed } from '@angular/core/testing';
import { METRICS, metricInfo } from '@shared/config/metric-catalog';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { describe, expect, it } from 'vitest';
import { ICON_NAMES } from './icon';
import { MetricHintComponent } from './metric-hint';

const render = (metric: string) => {
  const fixture = TestBed.createComponent(MetricHintComponent);
  fixture.componentRef.setInput('metric', metric);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = el.querySelector('button')!;
  const tip = el.querySelector('[role="tooltip"]') as HTMLElement;
  const act = (event: string, init?: KeyboardEventInit) => {
    button.dispatchEvent(
      init ? new KeyboardEvent(event, init) : new Event(event),
    );
    fixture.detectChanges();
  };
  return { fixture, el, button, tip, act };
};

describe('MetricHintComponent (S10.109)', () => {
  it('names the metric for a screen reader and points at its text', () => {
    const { button, tip } = render('balance');
    expect(button.getAttribute('aria-label')).toBe('About Balance');
    expect(button.getAttribute('aria-describedby')).toBe(tip.id);
    expect(tip.textContent).toContain(metricInfo('balance').description);
    expect(tip.textContent).toContain(metricInfo('balance').example);
    expect(tip.hidden).toBe(true);
  });

  it('draws an icon of the kit, a glyph only in its text form: no emoji (S10.127)', () => {
    const goals = render('goals').button;
    expect(goals.querySelector('sfl-icon')).not.toBeNull();
    expect(goals.textContent).not.toContain('⚽');
    const won = render('won').button;
    expect(won.querySelector('sfl-icon')).toBeNull();
    expect(won.textContent?.trim()).toBe('W\uFE0E');
  });

  it('every icon the catalog names is in the kit', () => {
    for (const m of Object.values(METRICS))
      if (m.svg) expect(ICON_NAMES, m.key).toContain(m.svg);
  });

  it('shows on focus and hover, Escape hides it', () => {
    const { tip, act, button } = render('points');
    act('focus');
    expect(tip.hidden).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    act('keydown', { key: 'Escape' });
    expect(tip.hidden).toBe(true);
    act('blur');
    act('mouseenter');
    expect(tip.hidden).toBe(false);
    act('mouseleave');
    expect(tip.hidden).toBe(true);
  });

  it('a tap pins it open and a second tap closes it: a phone has no hover', () => {
    const { tip, button, fixture } = render('form');
    button.click();
    fixture.detectChanges();
    expect(tip.hidden).toBe(false);
    button.click();
    fixture.detectChanges();
    expect(tip.hidden).toBe(true);
  });

  it('a tap on the hint does not reach the header around it (no sorting)', () => {
    const { button } = render('goals');
    const event = new MouseEvent('click', { bubbles: true });
    let reached = false;
    button.parentElement!.addEventListener('click', () => (reached = true));
    button.dispatchEvent(event);
    expect(reached).toBe(false);
  });

  it('tells the rule of the system chosen in the header', () => {
    const store = TestBed.inject(RatingSystemStore);
    store.choose('Ancient');
    const { el, fixture } = render('points');
    const rule = () => el.querySelector('[data-rule]')?.textContent?.trim();
    expect(rule()).toBe(metricInfo('points').bySystem!.Ancient);
    store.choose('Positional');
    fixture.detectChanges();
    expect(rule()).toBe(metricInfo('points').bySystem!.Positional);
    // A metric alike in both systems has no rule of its own
    expect(render('goals').el.querySelector('[data-rule]')).toBeNull();
  });
});
