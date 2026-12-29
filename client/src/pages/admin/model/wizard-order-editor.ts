import {
  computed,
  inject,
  Injectable,
  linkedSignal,
  signal,
} from '@angular/core';
import { isEqual } from 'lodash-es';
import { playerFace } from '@entities/player';
import { renumber } from '@features/game-edit';
import { goalWeight, isAfterHeader } from '@sfl/domain';
import {
  goalHelpers,
  hasAttack,
  type GameEvent,
  type GameEventKind,
  type GoalAttack,
} from '@sfl/schemas';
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

type GoalForm = Omit<GameEvent, 'n'>;
const EMPTY_GOAL: GoalForm = {
  kind: 'goal',
  teamId: '',
  authorId: '',
  assistIds: [],
};

const FIELD = {
  goal: 'goalsByFoot',
  head: 'goalsByHead',
  penalty: 'goalsByPenalty',
  own: 'goalsByOwn',
} as const;

/** How the ball went in (S10.222): straight from the attack, or by a penalty or an own goal. */
export const GOAL_WAYS = ['Straight', 'Penalty', 'Own goal'] as const;
export type GoalWay = (typeof GOAL_WAYS)[number];
export const ATTACK_ENDS = ['Foot', 'Header'] as const;
export type AttackEnd = (typeof ATTACK_ENDS)[number];

/**
 * The choices of a goal without its number and without what the server may add; a kind that has
 * no attack loses it, and the scorer is never among those who passed.
 */
const formOf = (e: GoalForm): GoalForm => {
  const attack = hasAttack(e.kind) ? e.attack : undefined;
  const attackerId = attack && e.attackerId;
  return {
    kind: e.kind,
    teamId: e.teamId,
    authorId: e.authorId,
    assistIds: e.assistIds.filter(id => id !== e.authorId && id !== attackerId),
    ...(attack ? { attack } : {}),
    ...(attackerId ? { attackerId } : {}),
  };
};

/** One number of the totals the editor changed. */
interface TotalChange {
  playerId: string;
  teamId: string;
  key: (typeof FIELD)[GameEventKind] | 'assists';
  by: 1 | -1;
}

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

/**
 * The editor of the goal order (board Order), one per visit of the step: the goal open in
 * place, the three choices (team, scorer, assists) and the lists on the right. The order itself
 * lives in the store through `WizardState`, so the review and the marks of the steps see it.
 *
 * There is no button to save a goal (S10.213): every choice goes to the order at once and the
 * page saves itself. A goal without a scorer is not a goal yet: it stays in `draft` and the
 * order keeps what it had.
 */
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
  /** The place of the open goal; a new one stands after the last. */
  private readonly at = signal<number | null>(null);
  /** The open goal while it has no scorer: not in the order, the order keeps the old goal. */
  private readonly draft = signal<GoalForm | null>(null);
  /** The open goal as it was when it was opened, for "Undo". */
  private readonly before = signal<GoalForm | null>(null);
  /** The open goal, null when none is; one that is gone from the order closes by itself. */
  readonly editing = computed(() => {
    const at = this.at();
    return at !== null && (at < this.w.events().length || this.draft())
      ? at
      : null;
  });
  /** The goal of the order the editor changes, null while a new one has no scorer. */
  private readonly placed = computed<GameEvent | null>(
    () => this.w.events()[this.editing() ?? -1] ?? null,
  );
  /** A new goal is open and not in the order yet. */
  readonly adding = computed(() => this.editing() !== null && !this.placed());
  private readonly form = computed<GoalForm>(
    () => this.draft() ?? this.placed() ?? EMPTY_GOAL,
  );
  readonly goalTeam = computed(() => this.form().teamId);
  readonly goalKind = computed(() => this.form().kind);
  readonly goalAuthor = computed(() => this.form().authorId);
  readonly goalAssists = computed(() => this.form().assistIds);
  /** Who touched it last before the own goal, or who was fouled before the penalty. */
  readonly goalAttacker = computed(() => this.form().attackerId ?? null);
  readonly goalWay = computed<GoalWay>(() => {
    const kind = this.goalKind();
    return kind === 'own'
      ? 'Own goal'
      : kind === 'penalty'
        ? 'Penalty'
        : 'Straight';
  });
  /** Empty in a penalty or an own goal saved before the question was asked. */
  readonly attackEnd = computed<AttackEnd | ''>(() => {
    const form = this.form();
    if (hasAttack(form.kind) && !form.attack) return '';
    return isAfterHeader(form) ? 'Header' : 'Foot';
  });
  /** The title of the third question; empty when the goal has none. */
  readonly attackerQuestion = computed(() =>
    !this.form().attack
      ? ''
      : this.goalKind() === 'own'
        ? 'Last touch'
        : 'Who was fouled?',
  );
  /** The way changed and the scorer is not known yet: the team is, so anybody on his side may be. */
  private readonly pending = computed(
    () => !!this.goalTeam() && !this.goalAuthor(),
  );
  /** What the open goal changed in the totals: "Undo" gives it back. */
  private shifted: TotalChange[] = [];
  /** Something of the open goal differs from what it was when it was opened. */
  readonly canUndo = computed(() => {
    const before = this.before();
    return !!before && !isEqual(before, formOf(this.form()));
  });
  /** The goal of the order lost its scorer in the editor: the order keeps it as it was. */
  readonly scorerMissing = computed(() =>
    this.placed() && !this.goalAuthor()
      ? 'Choose who scored. Until then the goal stays as it was.'
      : '',
  );
  /** What happened to the last choice: one quiet line in place of the button. */
  readonly saveSign = computed<{ text: string; tone: 'ok' | 'wait' | 'bad' }>(
    () => {
      if (!this.goalAuthor())
        return this.placed()
          ? {
              text: 'Not saved: nobody scored it',
              tone: 'bad',
            }
          : {
              text: 'Choose who scored: the goal is added at once.',
              tone: 'wait',
            };
      if (this.w.store.orderWaits())
        return {
          text: 'Kept on this page. Saved once every goal and assist is placed.',
          tone: 'wait',
        };
      const status = this.w.saveStatus();
      switch (status.state) {
        case 'saved':
          return { text: 'Saved', tone: 'ok' };
        case 'saving':
          return { text: 'Saving…', tone: 'wait' };
        case 'pending':
          return this.w.game().id
            ? { text: 'Saved on its own in a few seconds', tone: 'wait' }
            : { text: status.hint, tone: 'wait' };
        case 'readonly':
          return { text: status.label, tone: 'wait' };
        case 'new':
          return { text: 'The game is not created yet', tone: 'wait' };
        default:
          return { text: status.hint, tone: 'bad' };
      }
    },
  );
  /**
   * A name for each goal of the order that outlives its changes: the list keeps the element of a
   * goal (and an open select in it) when a choice or the answer of the server replaces the event.
   */
  private nextId = 0;
  private readonly goalIds = linkedSignal<number, number[]>({
    source: () => this.w.events().length,
    computation: (length, previous) => {
      const ids = (previous?.value ?? []).slice(0, length);
      while (ids.length < length) ids.push(this.nextId++);
      return ids;
    },
  });
  goalId(i: number) {
    return this.goalIds()[i];
  }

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
        goalHelpers(e).map(id => ({ id, name: this.w.nameOf(id), goal: e.n })),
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
    const goals = this.pending()
      ? this.pendingScorers()
      : this.live()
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
        : this.goalsOffered().map(g => ({
            authorId: g.authorId,
            kind: g.kind,
            teamId: g.teamId,
            meta: `${this.w.kindLabel[g.kind].toLowerCase()} · ${g.left ? `${g.left} left` : 'not in the totals'}`,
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
  /**
   * After "How did the ball go in?" was changed: everybody who could have done it. A goal that is
   * not in the totals yet is added to them.
   */
  private pendingScorers() {
    const kind = this.goalKind();
    const teamId = this.goalTeam();
    const left = this.goalsOffered();
    const side = kind === 'own' ? this.w.rivalOf(teamId) : teamId;
    return this.w.rowsOf(side).map(({ playerId: authorId }) => {
      const free = left.find(
        g => g.authorId === authorId && g.kind === kind && g.teamId === teamId,
      )?.left;
      return {
        authorId,
        kind,
        teamId,
        meta: this.live()
          ? ''
          : free
            ? `${free} left`
            : 'will be added to the totals',
      };
    });
  }
  /** The goals left in the totals, and always the one of the open goal. */
  private readonly goalsOffered = computed<GoalToPlace[]>(() => {
    const left = goalsToPlace(this.w.rows(), this.others(), this.w.teamIds());
    const e = this.placed();
    const listed =
      !e ||
      left.some(
        g =>
          g.authorId === e.authorId &&
          g.kind === e.kind &&
          g.teamId === e.teamId,
      );
    return listed
      ? left
      : [
          ...left,
          { authorId: e.authorId, kind: e.kind, teamId: e.teamId, left: 0 },
        ];
  });
  /** An own goal saved before the question about the attack: its people have no assists. */
  readonly oldOwn = computed(
    () => this.goalKind() === 'own' && !this.form().attack,
  );
  /** How many players a goal names besides its scorer and the player of the attack. */
  readonly passMax = computed(() => (this.oldOwn() ? 4 : 3));
  /**
   * Assisters: teammates of the team of the goal, not the scorer and not the player of the attack.
   * Who has no free assist is not in the list (S10.213); a chosen one always is, so he can be
   * taken back. With all the places taken the others are grey with the reason.
   */
  readonly passOptions = computed<SelectOption[]>(() => {
    const chosen = this.goalAssists();
    const full = chosen.length >= this.passMax();
    return this.helpers(chosen)
      .filter(p => p.id !== this.goalAuthor() && p.id !== this.goalAttacker())
      .map(({ option, ...p }) => ({
        ...option,
        ...(full && !p.taken
          ? { disabled: `${this.passMax()} is the most` }
          : null),
      }));
  });
  /**
   * The third question: the last touch before an own goal, or the fouled player. He gets an assist
   * too, so the totals need a free one; the scorer of the penalty may be the fouled player himself.
   */
  readonly attackerOptions = computed<SelectOption[]>(() => {
    const author = this.goalKind() === 'penalty' ? this.goalAuthor() : '';
    return [
      ...(author
        ? [{ id: author, ...this.face(author), meta: 'took it himself' }]
        : []),
      ...this.helpers([this.goalAttacker() ?? ''])
        .filter(p => p.id !== this.goalAuthor())
        .map(p => p.option),
    ];
  });
  /** The team of the goal; from totals only those with a free assist, and the ones chosen. */
  private helpers(chosen: readonly string[]) {
    const team = this.goalTeam();
    const free = freeAssists(this.w.rows(), this.others());
    const counted = !this.oldOwn() && !this.live();
    return this.w
      .rowsOf(team)
      .map(r => ({
        id: r.playerId,
        left: free.get(`${team}|${r.playerId}`) ?? 0,
        taken: chosen.includes(r.playerId),
      }))
      .filter(p => !counted || p.taken || p.left > 0)
      .map(p => ({
        ...p,
        option: {
          id: p.id,
          ...this.face(p.id),
          ...(counted
            ? { meta: p.left > 0 ? `${p.left} free` : 'not in the totals' }
            : null),
        },
      }));
  }
  /** Why "Who passed?" offers nobody; empty while there is somebody. */
  readonly nobodyPassed = computed(() =>
    this.goalTeam() && !this.passOptions().length
      ? this.live() || this.oldOwn()
        ? 'The team has nobody else.'
        : 'Nobody in the team has a free assist left. Add one on the statistics step.'
      : '',
  );
  /** "Wolf (Yellow) · header ×2 · assists Falcon, Lynx · 3 people" of the goal in the editor. */
  readonly goalPreview = computed(() => {
    const author = this.goalAuthor();
    if (!author) return '';
    const team = this.goalTeam();
    const kind = this.goalKind();
    const own = kind === 'own';
    const people = this.goalAssists().map(id => this.w.nameOf(id));
    const attacker = this.goalAttacker();
    const weight = goalWeight(this.form()) === 2 ? ' ×2' : '';
    const who = own
      ? `Own goal${weight} by ${this.w.nameOf(author)} (${this.w.teamName(this.w.rivalOf(team))}) · counts for ${this.w.teamName(team)}`
      : `${this.w.nameOf(author)} (${this.w.teamName(team)}) · ${this.w.kindLabel[kind].toLowerCase()}${weight}`;
    const first = attacker
      ? ` · ${own ? 'last touch' : 'fouled'} ${this.w.nameOf(attacker)}`
      : '';
    const others = people.length
      ? ` · ${this.oldOwn() ? 'involved' : 'assists'} ${people.join(', ')}`
      : own || attacker
        ? ''
        : ' · no assist';
    const count = new Set([author, ...this.goalAssists(), attacker ?? author])
      .size;
    return `${who}${first}${others} · ${count} ${count === 1 ? 'person' : 'people'}`;
  });

  /** "Skip, order unknown" drops the order; the other modes keep it. */
  setOrderMode(mode: OrderMode) {
    this.w.orderMode.set(mode);
    this.closeGoal();
    if (mode === 'Skip, order unknown') this.w.store.setEvents(null);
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
    // Nobody scored it: not a goal, so the order keeps the one it has
    if (!option) {
      this.draft.set({
        ...EMPTY_GOAL,
        ...this.wayFields(
          this.goalWay() === 'Own goal' ? 'Straight' : this.goalWay(),
        ),
      });
      return;
    }
    if (this.pending()) return this.setPendingScorer(option.authorId);
    const kind =
      option.kind !== 'live'
        ? option.kind
        : this.goalKind() === 'own'
          ? 'goal'
          : this.goalKind();
    // Another team or an own goal: the people named before do not belong to this goal
    const old = this.placed();
    const keep =
      !!old &&
      old.teamId === option.teamId &&
      (old.kind === 'own') === (kind === 'own');
    // The team is not chosen: it follows from the scorer (an own goal counts for the rivals)
    this.write({
      kind,
      teamId: option.teamId,
      authorId: option.authorId,
      assistIds: keep ? old.assistIds : [],
      // A goal saved without the attack stays so until somebody answers
      attack:
        keep && old.kind === kind ? old.attack : (this.form().attack ?? 'foot'),
      attackerId: keep ? old.attackerId : undefined,
    });
  }
  /** The kind and the attack of a goal that went in this way after the attack it has now. */
  private wayFields(way: GoalWay): Pick<GoalForm, 'kind' | 'attack'> {
    const attack: GoalAttack = isAfterHeader(this.form()) ? 'head' : 'foot';
    if (way === 'Straight')
      return { kind: attack === 'head' ? 'head' : 'goal' };
    return { kind: way === 'Penalty' ? 'penalty' : 'own', attack };
  }
  /**
   * "How did the ball go in?" (S10.222). The attack stays: the scorer of a goal becomes the last
   * touch of an own goal, and back. Who put it into his own net is then to be chosen.
   */
  setWay(way: GoalWay) {
    if (way === this.goalWay()) return;
    const now = this.form();
    const fields = this.wayFields(way);
    if (!now.teamId) {
      this.draft.set({ ...EMPTY_GOAL, ...fields });
      return;
    }
    const wasOwn = now.kind === 'own';
    this.convert({
      ...now,
      ...fields,
      authorId:
        way === 'Own goal'
          ? ''
          : wasOwn
            ? (now.attackerId ?? '')
            : now.authorId,
      attackerId:
        way === 'Own goal' ? now.attackerId || now.authorId : undefined,
    });
  }
  /** "How did the attack end?": the header weighs 2 whatever the way. */
  setAttackEnd(end: AttackEnd) {
    const now = this.form();
    const attack: GoalAttack = end === 'Header' ? 'head' : 'foot';
    if (!hasAttack(now.kind))
      return this.convert({
        ...now,
        kind: attack === 'head' ? 'head' : 'goal',
      });
    // An old own goal named up to 4 people at once: the first of them was the last on the ball
    const [first, ...rest] = now.assistIds;
    this.convert(
      now.assistIds.length > 3
        ? { ...now, attack, attackerId: first, assistIds: rest }
        : { ...now, attack },
    );
  }
  /** The last touch or the fouled player; one who passed before is not named twice. */
  setAttacker(id: string | null) {
    this.write({ ...this.form(), attackerId: id ?? undefined });
  }
  setAssists(assistIds: readonly string[]) {
    this.write({ ...this.form(), assistIds: [...assistIds] });
  }
  /**
   * The scorer after a change of the way. A goal of the totals that waits for its place is taken as
   * it is and the old one goes back to the list; else the old goal becomes the new one in the totals.
   */
  private setPendingScorer(authorId: string) {
    const next: GoalForm = { ...this.form(), authorId };
    const waits = goalsToPlace(
      this.w.rows(),
      this.others(),
      this.w.teamIds(),
    ).some(
      g =>
        g.authorId === authorId &&
        g.kind === next.kind &&
        g.teamId === next.teamId,
    );
    if (this.live() || !waits) return this.convert(next);
    const free = freeAssists(this.w.rows(), this.others());
    const has = (id: string | undefined) =>
      (free.get(`${next.teamId}|${id}`) ?? 0) > 0;
    this.write({
      ...next,
      attackerId: has(next.attackerId) ? next.attackerId : undefined,
      assistIds: next.assistIds.filter(has),
    });
  }
  /** A change of what the goal is: the totals follow it, from totals too. */
  private convert(next: GoalForm) {
    this.write(next, true);
  }
  /** Live: a new goal opens at the end of the order. */
  startNew() {
    this.at.set(this.w.events().length);
    this.shifted = [];
    this.draft.set(EMPTY_GOAL);
    this.before.set(null);
  }
  /** The next goal of the list goes to the end of the order and opens for its assists. */
  placeNext(g: GoalToPlace) {
    this.startNew();
    this.write({
      kind: g.kind,
      teamId: g.teamId,
      authorId: g.authorId,
      assistIds: [],
      attack: 'foot',
    });
  }
  openGoal(i: number) {
    if (this.editing() === i) return this.closeGoal();
    this.at.set(i);
    this.shifted = [];
    this.draft.set(null);
    this.before.set(formOf(this.w.events()[i]));
  }
  closeGoal() {
    this.at.set(null);
    this.shifted = [];
    this.draft.set(null);
    this.before.set(null);
  }
  /** The open goal and the totals it changed get back what they were when it was opened. */
  undo() {
    const before = this.before();
    if (!before) return;
    const back = this.shifted;
    this.write(before);
    // Live, the totals have followed the goal back already
    if (!this.live())
      this.change(back.map(c => ({ ...c, by: c.by === 1 ? -1 : 1 })));
    this.shifted = [];
  }
  /**
   * A choice of the editor: a goal with a scorer goes to the order; live, and when the goal became
   * another one (`follow`), its totals go with it.
   */
  private write(next: GoalForm, follow = this.live()) {
    const at = this.editing();
    if (at === null) return;
    if (!next.authorId) return this.draft.set(next);
    const events = this.w.events();
    const old = events[at] ?? null;
    const event: GameEvent = { n: at + 1, ...formOf(next) };
    if (!old || !isEqual(formOf(old), formOf(next))) {
      if (follow) this.shiftTotals(old, event);
      this.w.store.setEvents(
        old ? events.map((e, i) => (i === at ? event : e)) : [...events, event],
      );
    }
    this.draft.set(null);
    if (!old) {
      this.before.set(formOf(next));
      this.shifted = [];
    }
  }
  /** The goal leaves the order (from totals: to place again; live: its totals go too). */
  removeGoal(i: number) {
    this.closeGoal();
    if (this.live()) this.shiftTotals(this.w.events()[i] ?? null, null);
    const half = this.w.halfTimeAfter();
    const ids = this.goalIds().filter((_, index) => index !== i);
    this.w.store.setEvents(
      renumber(this.w.events().filter((_, index) => index !== i)),
    );
    this.goalIds.set(ids);
    const next = halfTimeAfterRemoval(half, i);
    if (next !== half) this.w.store.updateGameFields({ halfTimeAfter: next });
  }
  /** The totals lose what the old goal gave and get what the new one gives. */
  private shiftTotals(old: GameEvent | null, next: GameEvent | null) {
    const parts = (e: GameEvent, by: 1 | -1): TotalChange[] => [
      {
        playerId: e.authorId,
        teamId: e.kind === 'own' ? this.w.rivalOf(e.teamId) : e.teamId,
        key: FIELD[e.kind],
        by,
      },
      ...goalHelpers(e).map(id => ({
        playerId: id,
        teamId: e.teamId,
        key: 'assists' as const,
        by,
      })),
    ];
    this.shifted.push(
      ...this.change([
        ...(old ? parts(old, -1) : []),
        ...(next ? parts(next, 1) : []),
      ]),
    );
  }
  /** Writes the changes and returns those that were made: a number never goes below zero. */
  private change(changes: readonly TotalChange[]): TotalChange[] {
    return changes.filter(c => {
      const row = this.w
        .rows()
        .find(r => r.playerId === c.playerId && r.teamId === c.teamId);
      if (!row || (row[c.key] ?? 0) + c.by < 0) return false;
      this.w.stepStat(row, c.key, c.by);
      return true;
    });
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
    if (next.order.some((g, at) => g !== at)) {
      const ids = this.goalIds();
      this.w.store.setEvents(renumber(next.order.map(g => events[g])));
      this.goalIds.set(next.order.map(g => ids[g]));
    }
    if (next.halfTimeAfter !== half)
      this.w.store.updateGameFields({ halfTimeAfter: next.halfTimeAfter });
  }
}
