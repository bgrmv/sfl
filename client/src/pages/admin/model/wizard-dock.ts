import { computed, Injectable, signal } from '@angular/core';

/** A floating panel of the wizard as the dock knows it (S10.99, S10.103). */
export interface DockPanel {
  id: string;
  /** "to-do list", "note": the labels of the buttons say it. */
  name: string;
  icon: string;
  /** A number on the icon (the open items); null shows none. */
  badge: number | null;
  /** A dot on the icon: there is something inside (the note has text). */
  dot: boolean;
  /** The frame of the icon: green done, red open; none for a note. */
  tone: 'ok' | 'open' | null;
  folded: boolean;
}

/** The first panel opens in the bottom left corner, every next one this much higher and to the right. */
export const DOCK_SLOT_STEP = 24;
/** The lowest layer of the panels; the dock is above them all. */
export const PANEL_Z = 50;

/** The panel pressed last goes on top: the end of the order. */
export function toFront(order: readonly string[], id: string): string[] {
  return [...order.filter(x => x !== id), id];
}

/** The label of the button of a folded panel: "Open the to-do list · 2 open". */
export function dockLabel(p: Pick<DockPanel, 'name' | 'badge'>): string {
  return `Open the ${p.name}${p.badge ? ` · ${p.badge} open` : ''}`;
}

/**
 * The panels floating over the wizard and their dock, like the windows of a desktop:
 * a folded panel is an icon in the bottom left corner; the panel pressed last is on top.
 */
@Injectable()
export class WizardDock {
  private readonly all = signal<DockPanel[]>([]);
  /** The order of the layers: the last is on top. */
  private readonly order = signal<string[]>([]);
  /** The order the panels came in: the place of the first show. */
  private readonly arrived = signal<string[]>([]);

  readonly panels = this.all.asReadonly();
  readonly folded = computed(() => this.all().filter(p => p.folded));

  register(panel: DockPanel) {
    this.all.update(list => [...list.filter(p => p.id !== panel.id), panel]);
    this.order.update(o => toFront(o, panel.id));
    this.arrived.update(a => (a.includes(panel.id) ? a : [...a, panel.id]));
  }
  unregister(id: string) {
    this.all.update(list => list.filter(p => p.id !== id));
    this.order.update(o => o.filter(x => x !== id));
  }
  update(id: string, patch: Partial<Omit<DockPanel, 'id'>>) {
    this.all.update(list =>
      list.map(p => (p.id === id ? { ...p, ...patch } : p)),
    );
  }
  isFolded(id: string) {
    return this.all().find(p => p.id === id)?.folded ?? false;
  }
  minimize(id: string) {
    this.update(id, { folded: true });
  }
  restore(id: string) {
    this.update(id, { folded: false });
    this.front(id);
  }
  front(id: string) {
    if (this.order().at(-1) !== id) this.order.update(o => toFront(o, id));
  }
  z(id: string) {
    return PANEL_Z + Math.max(0, this.order().indexOf(id));
  }
  /** 0 for the first panel ever shown, 1 for the next: the offset of its first place. */
  slot(id: string) {
    return Math.max(0, this.arrived().indexOf(id));
  }
}
