import { computed, Service, signal } from '@angular/core';

/**
 * One moving preview at a time (S15.22): a page of games with ten of them would be restless, and a
 * phone would load them all at once. Who came into view first plays first, the next one after it.
 */
@Service()
export class MotionTurn {
  private readonly waiting = signal<readonly object[]>([]);
  readonly current = computed(() => this.waiting()[0] ?? null);

  join(who: object) {
    this.waiting.update(list => (list.includes(who) ? list : [...list, who]));
  }

  leave(who: object) {
    this.waiting.update(list =>
      list.includes(who) ? list.filter(x => x !== who) : list,
    );
  }
}
