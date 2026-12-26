import { computed, inject, Injectable, signal } from '@angular/core';
import { playerFace } from '@entities/player';
import { renumber } from '@features/game-edit';
import type { GameEvent, GameEventKind } from '@sfl/schemas';
import type { SelectOption } from '@shared/ui/kit';
import { freeAssists, goalsToPlace, type GoalToPlace } from './goal-pool';
import {
  halfTimeAfterRemoval,
  moveInSequence,
  sequenceOf,
} from './goal-sequence';
import { type OrderMode, WizardState } from './wizard.state';
import {
  totalsOfOrder,
  totalsOfRows,
  type OrderCheckKey,
  orderChecks,
} from './wizard-summary';

/**
 * The editor of the goal order (board Order), one per visit of the step: the goal open in
 * place, the three choices (team, scorer, assists) and the lists on the right. The order itself
 * lives in the store through `WizardState`, so the review and the marks of the steps see it.
 */
const FIELD = {
  goal: 'goalsByFoot',
  head: 'goalsByHead',
  penalty: 'goalsByPenalty',
  own: 'goalsByOwn',
} as const;

/** The icon and the weight of the kinds a scorer can have. */
const KIND_OPTIONS = [
  { id: 'goal', icon: 'goal', meta: '+1 on the score' },
  { id: 'head', icon: 'goal-head', meta: '+2 on the score' },
  { id: 'penalty', icon: 'penalty', meta: '+1 on the score' },
] as const;

/** An option of the scorer: what the goal gets when it is chosen. */
interface ScorerOption extends SelectOption {
  authorId: string;
  kind: GameEventKind | 'live';
  /** The team the goal counts for. */
  teamId: string;
}

/** A transfer is in both teams, so the team is a part of the id. */
const scorerId = (authorId: string, kind: string, teamId: string) =>
  `${authorId}|${kind}|${teamId}`;

@Injectable()
export class WizardOrderEditor {
  private readonly w = inject(WizardState);

  readonly checkIcon: Record<OrderCheckKey, string> = {
    goal: 'goal',
    head: 'ball',
    penalty: 'penalty',
    own: 'goal',
    assist: 'assist',
    people: 'players',
  };
  /** Every goal and assist of the totals against the order (S10.27: the order places the totals). */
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
  /** Every assist given in the order, the goal it belongs to. */
  readonly assistsUsed = computed(() =>
    this.w
      .events()
      .flatMap(e =>
        e.kind === 'own'
          ? []
          : e.assistIds.map(id => ({ id, name: this.w.nameOf(id), goal: e.n })),
      ),
  );
  readonly assistsTotal = computed(() => totalsOfRows(this.w.rows()).assist);
  /** Players whose assists of the totals are not all given in the order yet, with how many are left. */
  readonly assistsLeft = computed(() => {
    const free = freeAssists(this.w.rows(), this.w.events());
    return this.w
      .rows()
      .map(r => ({
        id: r.playerId,
        name: this.w.nameOf(r.playerId),
        left: free.get(`${r.teamId}|${r.playerId}`) ?? 0,
      }))
      .filter(p => p.left > 0);
  });
  /** "Live scorer": every goal changes the totals of its players, the order stays complete. */
  readonly live = computed(() => this.w.orderMode() === 'Live scorer');
  /** The value of the scorer select for the goal in the editor. */
  readonly scorerValue = computed(() => {
    const kind = this.goalKind();
    return this.goalAuthor()
      ? scorerId(
          this.goalAuthor(),
          this.live() && kind !== 'own' ? 'live' : kind,
          this.goalTeam(),
        )
      : null;
  });
  /**
   * The scorers the editor offers: from totals, the goals left of the team of the goal and the
   * own goals of the rivals; live, every player of the team and every rival for an own goal.
   * They stand under the team the goal counts for, the own goals last (S10.85).
   */
  readonly scorerOptions = computed<ScorerOption[]>(() => {
    const goals = this.live()
      ? this.w.teams().flatMap(t =>
          this.w.rowsOf(t.id).flatMap(r => [
            {
              authorId: r.playerId,
              kind: 'live' as const,
              teamId: t.id,
              meta: '',
            },
            {
              authorId: r.playerId,
              kind: 'own' as const,
              teamId: this.w.rivalOf(t.id),
              meta: 'own goal',
            },
          ]),
        )
      : goalsToPlace(this.w.rows(), this.others(), this.w.teamIds()).map(g => ({
          authorId: g.authorId,
          kind: g.kind,
          teamId: g.teamId,
          meta: `${this.w.kindLabel[g.kind].toLowerCase()} · ${g.left} left`,
        }));
    const options = this.w.teams().flatMap(t =>
      goals
        .filter(g => g.teamId === t.id)
        .map(g => ({
          ...g,
          id: scorerId(g.authorId, g.kind, g.teamId),
          ...this.face(g.authorId),
          group:
            g.kind === 'own'
              ? `Own goal for ${this.w.teamName(t.id)}`
              : this.w.teamName(t.id),
        })),
    );
    // The select shows the groups in the order they first appear
    return [
      ...options.filter(o => o.kind !== 'own'),
      ...options.filter(o => o.kind === 'own'),
    ];
  });
  /** Live: the kinds of a goal of a teammate. */
  readonly kindOptions: readonly SelectOption[] = KIND_OPTIONS.map(k => ({
    ...k,
    label: this.w.kindLabel[k.id],
  }));
  /** How many players a goal names besides its scorer. */
  readonly passMax = computed(() => (this.goalKind() === 'own' ? 4 : 3));
  /**
   * Assisters (or the people of an own goal): teammates of the team of the goal, not the scorer.
   * Who cannot be chosen is grey with the reason; a chosen one can always be taken back.
   */
  readonly passOptions = computed<SelectOption[]>(() => {
    const team = this.goalTeam();
    const free = freeAssists(this.w.rows(), this.others());
    const counted = this.goalKind() !== 'own' && !this.live();
    const chosen = this.goalAssists();
    const full = chosen.length >= this.passMax();
    return this.w
      .rows()
      .filter(r => r.teamId === team && r.playerId !== this.goalAuthor())
      .map(r => {
        const left = free.get(`${team}|${r.playerId}`) ?? 0;
        const reason = chosen.includes(r.playerId)
          ? ''
          : counted && left <= 0
            ? 'No free assist'
            : full
              ? `${this.passMax()} is the most`
              : '';
        return {
          id: r.playerId,
          ...this.face(r.playerId),
          ...(counted ? { meta: `${left} free` } : null),
          ...(reason ? { disabled: reason } : null),
        };
      });
  });
  /** "Wolf (Yellow) · header ×2 · assists Falcon, Lynx · 3 people" of the goal in the editor. */
  readonly goalPreview = computed(() => {
    const author = this.goalAuthor();
    if (!author) return '';
    const team = this.goalTeam();
    const kind = this.goalKind();
    const own = kind === 'own';
    const people = this.goalAssists().map(id => this.w.nameOf(id));
    const who = own
      ? `Own goal by ${this.w.nameOf(author)} (${this.w.teamName(this.w.rivalOf(team))}) · counts for ${this.w.teamName(team)}`
      : `${this.w.nameOf(author)} (${this.w.teamName(team)}) · ${this.w.kindLabel[kind].toLowerCase()}${kind === 'head' ? ' ×2' : ''}`;
    const others = people.length
      ? ` · ${own ? 'involved' : 'assists'} ${people.join(', ')}`
      : own
        ? ''
        : ' · no assist';
    const count = people.length + 1;
    return `${who}${others} · ${count} ${count === 1 ? 'person' : 'people'}`;
  });

  readonly canAddGoal = computed(
    () => !!this.goalTeam() && !!this.goalAuthor(),
  );

  /**
   * The editor lives as long as the game is made, so an open goal survives a visit to other
   * steps; a goal that is gone from the order (the totals changed) closes.
   */
  revalidate() {
    const at = this.editing();
    if (at !== null && at > this.w.events().length) this.closeGoal();
  }

  /** "Skip, order unknown" drops the order; the other modes keep it. */
  setOrderMode(mode: OrderMode) {
    this.w.orderMode.set(mode);
    if (mode !== 'Skip, order unknown') return this.closeGoal();
    this.closeGoal();
    this.w.store.setEvents(null);
  }
  private face(playerId: string) {
    return playerFace(
      this.w.players().find(p => p.id === playerId) ?? {
        id: playerId,
        displayName: this.w.nameOf(playerId),
      },
    );
  }
  /** An option of `scorerOptions`: the kind comes from the totals; live, it is chosen apart. */
  setScorer(id: string | null) {
    const option = this.scorerOptions().find(o => o.id === id);
    const team = option?.teamId ?? '';
    const kind =
      option?.kind !== 'live'
        ? (option?.kind ?? this.goalKind())
        : this.goalKind() === 'own'
          ? 'goal'
          : this.goalKind();
    // Another team or an own goal: the people named before do not belong to this goal
    if (
      team !== this.goalTeam() ||
      (kind === 'own') !== (this.goalKind() === 'own')
    )
      this.goalAssists.set([]);
    // The team is not chosen: it follows from the scorer (an own goal counts for the rivals)
    this.goalTeam.set(team);
    this.goalKind.set(kind);
    this.goalAuthor.set(option?.authorId ?? '');
    this.goalAssists.update(ids => ids.filter(x => x !== option?.authorId));
  }
  /** Live: the kind of the goal of a teammate (an own goal is chosen as the scorer). */
  setKind(kind: GameEventKind) {
    this.goalKind.set(kind);
  }
  /** Live: a new goal opens at the end of the order. */
  startNew() {
    this.editing.set(this.w.events().length);
    this.goalTeam.set('');
    this.goalKind.set('goal');
    this.goalAuthor.set('');
    this.goalAssists.set([]);
  }
  /** The next goal of the list goes to the end of the order and opens for its assists. */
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
    this.goalTeam.set('');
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
    const half = this.w.halfTimeAfter();
    this.w.store.setEvents(
      renumber(this.w.events().filter((_, index) => index !== i)),
    );
    const next = halfTimeAfterRemoval(half, i);
    if (next !== half) this.w.store.updateGameFields({ halfTimeAfter: next });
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
            key: 'assists' as const,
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
  /** The lines of the order: the goals and, when the game has halves, the half-time between them. */
  readonly sequence = computed(() =>
    sequenceOf(
      this.w.events().length,
      this.w.halvesNeeded() ? this.w.halfTimeAfter() : null,
    ),
  );
  /** A line (a goal or the half-time) moved by a drag or by its buttons (owner 2026-12-21). */
  moveLine(from: number, to: number) {
    if (from === to || this.w.locked()) return;
    const events = this.w.events();
    const half = this.w.halvesNeeded() ? this.w.halfTimeAfter() : null;
    const next = moveInSequence(events.length, half, from, to);
    this.closeGoal();
    if (next.order.some((g, at) => g !== at))
      this.w.store.setEvents(renumber(next.order.map(g => events[g])));
    if (next.halfTimeAfter !== half)
      this.w.store.updateGameFields({ halfTimeAfter: next.halfTimeAfter });
  }
}
