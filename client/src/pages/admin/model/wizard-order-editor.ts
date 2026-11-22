import { computed, inject, Injectable, signal } from '@angular/core';
import { renumber } from '@features/game-edit';
import type { GameEvent, GameEventKind } from '@sfl/schemas';
import { freePasses, goalsToPlace, type GoalToPlace } from './goal-pool';
import { type OrderMode, WizardState } from './wizard.state';
import {
  totalsOfOrder,
  totalsOfRows,
  type OrderCheckKey,
  orderChecks,
} from './wizard-summary';

/**
 * The editor of the goal order (board Order), one per visit of the step: the goal open in
 * place, the three choices (team, scorer, passes) and the lists on the right. The order itself
 * lives in the store through `WizardState`, so the review and the marks of the steps see it.
 */
const FIELD = {
  goal: 'goalsByLeg',
  head: 'goalsByHead',
  penalty: 'goalsByPenalty',
  own: 'goalsByAuto',
} as const;

@Injectable()
export class WizardOrderEditor {
  private readonly w = inject(WizardState);

  readonly checkIcon: Record<OrderCheckKey, string> = {
    goal: 'goal',
    head: 'ball',
    penalty: 'penalty',
    own: 'goal',
    pass: 'pass',
    people: 'players',
  };
  /** Every goal and pass of the totals against the order (S10.27: the order places the totals). */
  readonly verify = computed(() =>
    orderChecks({
      totals: totalsOfRows(this.w.rows()),
      order: totalsOfOrder(this.w.events()),
      violations: this.w.orderProblems(),
    }),
  );
  // The form of a goal
  readonly goalTeam = signal('');
  readonly goalKind = signal<GameEventKind>('goal');
  readonly goalAuthor = signal('');
  readonly goalAssists = signal<string[]>([]);
  /** The goal of the order opened for a change, null while a new one is added. */
  readonly editing = signal<number | null>(null);

  /** The order without the goal open in the editor: what the editor may still take. */
  readonly others = computed(() => {
    const at = this.editing();
    return at === null
      ? this.w.events()
      : this.w.events().filter((_, i) => i !== at);
  });
  readonly goalsLeft = computed(() =>
    this.w.toPlace().reduce((s, g) => s + g.left, 0),
  );
  /** Every pass given in the order, the goal it belongs to. */
  readonly passesUsed = computed(() =>
    this.w
      .events()
      .flatMap(e =>
        e.kind === 'own'
          ? []
          : e.assistIds.map(id => ({ id, name: this.w.nick(id), goal: e.n })),
      ),
  );
  readonly passesTotal = computed(() => totalsOfRows(this.w.rows()).pass);
  /** "Live scorer": every goal changes the totals of its players, the order stays complete. */
  readonly live = computed(() => this.w.orderMode() === 'Live scorer');
  /** The value of the scorer select for the goal in the editor. */
  readonly scorerValue = computed(() =>
    this.live() && this.goalKind() !== 'own'
      ? `${this.goalAuthor()}|live`
      : `${this.goalAuthor()}|${this.goalKind()}`,
  );
  /**
   * The scorers the editor offers: from totals, the goals left of the team of the goal and the
   * own goals of the rivals; live, every player of the team and every rival for an own goal.
   */
  readonly scorerOptions = computed(() => {
    const team = this.goalTeam();
    if (this.live()) {
      const rival = this.w.rivalOf(team);
      return [
        ...this.w.rowsOf(team).map(r => ({
          value: `${r.playerId}|live`,
          own: false,
          label: r.playerData.nickname,
        })),
        ...this.w.rowsOf(rival).map(r => ({
          value: `${r.playerId}|own`,
          own: true,
          label: `${r.playerData.nickname} (${this.w.teamName(rival)}) · own goal`,
        })),
      ];
    }
    return goalsToPlace(this.w.rows(), this.others(), this.w.teamIds())
      .filter(g => g.teamId === team)
      .map(g => ({
        value: `${g.authorId}|${g.kind}`,
        own: g.kind === 'own',
        label:
          g.kind === 'own'
            ? `${this.w.nick(g.authorId)} (${this.w.teamName(this.w.rivalOf(team))}) · own goal · ${g.left} left`
            : `${this.w.nick(g.authorId)} · ${this.w.kindLabel[g.kind].toLowerCase()} · ${g.left} left`,
      }));
  });
  /** Passers (or the people of an own goal): teammates of the team of the goal, not the scorer. */
  readonly passOptions = computed(() => {
    const team = this.goalTeam();
    const free = freePasses(this.w.rows(), this.others());
    const own = this.goalKind() === 'own';
    return this.w
      .rows()
      .filter(r => r.teamId === team && r.playerId !== this.goalAuthor())
      .map(r => {
        const left = free.get(`${team}|${r.playerId}`) ?? 0;
        return {
          id: r.playerId,
          label:
            own || this.live()
              ? r.playerData.nickname
              : `${r.playerData.nickname} · ${left} free`,
          free: own || this.live() || left > 0,
        };
      });
  });
  readonly passSlots = computed(() =>
    this.goalKind() === 'own' ? [0, 1, 2, 3] : [0, 1, 2],
  );
  /** "Wolf (BMW) · header ×2 · passes Falcon, Lynx · 3 people" of the goal in the editor. */
  readonly goalPreview = computed(() => {
    const author = this.goalAuthor();
    if (!author) return '';
    const team = this.goalTeam();
    const kind = this.goalKind();
    const own = kind === 'own';
    const people = this.goalAssists().map(id => this.w.nick(id));
    const who = own
      ? `Own goal by ${this.w.nick(author)} (${this.w.teamName(this.w.rivalOf(team))}) · counts for ${this.w.teamName(team)}`
      : `${this.w.nick(author)} (${this.w.teamName(team)}) · ${this.w.kindLabel[kind].toLowerCase()}${kind === 'head' ? ' ×2' : ''}`;
    const others = people.length
      ? ` · ${own ? 'involved' : 'passes'} ${people.join(', ')}`
      : own
        ? ''
        : ' · no pass';
    const count = people.length + 1;
    return `${who}${others} · ${count} ${count === 1 ? 'person' : 'people'}`;
  });

  readonly canAddGoal = computed(
    () => !!this.goalTeam() && !!this.goalAuthor(),
  );

  /** "Skip, order unknown" drops the order; the other modes keep it. */
  setOrderMode(mode: OrderMode) {
    this.w.orderMode.set(mode);
    if (mode !== 'Skip, order unknown') return this.closeGoal();
    this.closeGoal();
    this.w.store.setEvents(null);
  }
  setAssist(slot: number, playerId: string) {
    const next = [...this.goalAssists()];
    next[slot] = playerId;
    this.goalAssists.set([...new Set(next.filter(Boolean))]);
  }
  /** The team whose score goes up: the scorer and the passes are chosen again. */
  setGoalTeam(teamId: string) {
    this.goalTeam.set(teamId);
    this.goalAuthor.set('');
    this.goalAssists.set([]);
  }
  /** `playerId|kind`: the kind comes from the totals of the scorer; live, it is chosen apart. */
  setScorer(value: string) {
    const [author, kind] = value.split('|');
    this.goalAuthor.set(author ?? '');
    if (kind === 'live') {
      if (this.goalKind() === 'own') this.goalKind.set('goal');
    } else if (kind) this.goalKind.set(kind as GameEventKind);
    this.goalAssists.set(this.goalAssists().filter(id => id !== author));
  }
  /** Live: the kind of the goal of a teammate (an own goal is chosen as the scorer). */
  setKind(kind: GameEventKind) {
    this.goalKind.set(kind);
  }
  /** Live: a new goal opens at the end of the order. */
  startNew() {
    this.editing.set(this.w.events().length);
    this.goalTeam.set(this.w.teamIds()[0]);
    this.goalKind.set('goal');
    this.goalAuthor.set('');
    this.goalAssists.set([]);
  }
  /** The next goal of the list goes to the end of the order and opens for its passes. */
  placeNext(g: GoalToPlace) {
    const n = this.w.events().length + 1;
    this.w.store.setEvents([
      ...this.w.events(),
      {
        n,
        kind: g.kind,
        teamId: g.teamId,
        authorId: g.authorId,
        assistIds: [],
      },
    ]);
    this.editing.set(null);
    this.openGoal(n - 1);
  }
  openGoal(i: number) {
    if (this.editing() === i) return this.closeGoal();
    const e = this.w.events()[i];
    this.editing.set(i);
    this.goalTeam.set(e.teamId);
    this.goalKind.set(e.kind);
    this.goalAuthor.set(e.authorId);
    this.goalAssists.set([...e.assistIds]);
  }
  closeGoal() {
    this.editing.set(null);
    this.goalAuthor.set('');
    this.goalAssists.set([]);
  }
  /** Saves the open goal in its place (live: a new one at the end, the totals follow). */
  saveGoal() {
    const at = this.editing();
    if (at === null || !this.canAddGoal()) return;
    const event: GameEvent = {
      n: at + 1,
      kind: this.goalKind(),
      teamId: this.goalTeam(),
      authorId: this.goalAuthor(),
      assistIds: this.goalAssists(),
    };
    const events = this.w.events();
    const old = events[at] ?? null;
    if (this.live()) this.shiftTotals(old, event);
    this.w.store.setEvents(
      at >= events.length
        ? [...events, event]
        : events.map((e, i) => (i === at ? event : e)),
    );
    this.closeGoal();
  }
  /** The goal leaves the order (from totals: to place again; live: its totals go too). */
  removeGoal(i: number) {
    this.closeGoal();
    if (this.live()) this.shiftTotals(this.w.events()[i] ?? null, null);
    this.w.store.setEvents(
      renumber(this.w.events().filter((_, index) => index !== i)),
    );
  }
  /** Live: the totals lose what the old goal gave and get what the new one gives. */
  private shiftTotals(old: GameEvent | null, next: GameEvent | null) {
    const parts = (e: GameEvent, by: 1 | -1) => [
      {
        playerId: e.authorId,
        teamId: e.kind === 'own' ? this.w.rivalOf(e.teamId) : e.teamId,
        key: FIELD[e.kind],
        by,
      },
      ...(e.kind === 'own'
        ? []
        : e.assistIds.map(id => ({
            playerId: id,
            teamId: e.teamId,
            key: 'passes' as const,
            by,
          }))),
    ];
    const changes = [
      ...(old ? parts(old, -1) : []),
      ...(next ? parts(next, 1) : []),
    ];
    for (const c of changes) {
      const row = this.w
        .rows()
        .find(r => r.playerId === c.playerId && r.teamId === c.teamId);
      if (row) this.w.stepStat(row, c.key, c.by);
    }
  }
  move(i: number, by: -1 | 1) {
    const list = [...this.w.events()];
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    this.closeGoal();
    [list[i], list[j]] = [list[j], list[i]];
    this.w.store.setEvents(renumber(list));
  }
}
