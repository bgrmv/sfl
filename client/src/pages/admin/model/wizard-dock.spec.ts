import { describe, expect, it } from 'vitest';
import { dockLabel, PANEL_Z, toFront, WizardDock } from './wizard-dock';

const panel = (id: string) => ({
  id,
  name: id,
  icon: 'check',
  badge: null,
  dot: false,
  tone: null,
  folded: false,
});

describe('WizardDock (S10.99, S10.103)', () => {
  it('the panel pressed last goes on top', () => {
    expect(toFront(['a', 'b', 'c'], 'a')).toEqual(['b', 'c', 'a']);
    const dock = new WizardDock();
    dock.register(panel('todos'));
    dock.register(panel('note'));
    expect(dock.z('note')).toBeGreaterThan(dock.z('todos'));
    dock.front('todos');
    expect(dock.z('todos')).toBe(PANEL_Z + 1);
    expect(dock.z('note')).toBe(PANEL_Z);
  });

  it('the first place: the first panel in the corner, the next one shifted; a panel back again keeps its slot', () => {
    const dock = new WizardDock();
    dock.register(panel('todos'));
    dock.register(panel('note'));
    expect([dock.slot('todos'), dock.slot('note')]).toEqual([0, 1]);
    dock.unregister('note');
    dock.register(panel('note'));
    expect(dock.slot('note')).toBe(1);
  });

  it('a folded panel is in the dock; restored, it leaves the dock and goes on top', () => {
    const dock = new WizardDock();
    dock.register(panel('todos'));
    dock.register(panel('note'));
    dock.minimize('todos');
    expect(dock.folded().map(p => p.id)).toEqual(['todos']);
    expect(dock.isFolded('todos')).toBe(true);
    dock.restore('todos');
    expect(dock.folded()).toEqual([]);
    expect(dock.z('todos')).toBeGreaterThan(dock.z('note'));
  });

  it('the label of the icon names the panel and its open items', () => {
    expect(dockLabel({ name: 'to-do list', badge: 2 })).toBe(
      'Open the to-do list · 2 open',
    );
    expect(dockLabel({ name: 'note', badge: null })).toBe('Open the note');
  });
});
