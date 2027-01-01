import { EnumTeamColor, teamColorLabel, teamColorVar } from '@entities/team';
import {
  DestroyRef,
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { MatDialog, type MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import {
  catchError,
  debounceTime,
  forkJoin,
  map,
  of,
  type Observable,
} from 'rxjs';
import {
  checksStatus,
  saveStatus as saveStatusOf,
  type CheckState,
  type WizardCheck,
} from './wizard-actions';
import {
  GameService,
  gameStage,
  SeasonStore,
  type GameStageMine,
  type IGameDTO,
  type TPlayerStatisticFinal,
} from '@entities/game';
import { GameNoteStore } from '@features/game-note';
import { gameName } from '@shared/lib/game-name';
import { AuthService } from '@shared/auth/auth.service';
import {
  ALL_TIME,
  captainRecord,
  byPositions,
  draftPool,
  draftStatChips,
  gamesToActivity,
  initials,
  lettersOf,
  pictureOf,
  knownForm,
  knownForms,
  personParts,
  pairReason,
  PLAYER_FILTERS,
  offeredPlayers,
  playerOptions,
  positionCounts,
  PlayersService,
  PlayersStatsStore,
  seasonMetadata,
  adminNameOf,
  adminNickname,
  type TPlayerFinal,
} from '@entities/player';
import {
  calculateGameMetadata,
  confirmationRefusal,
  sendsBack,
  scoreMismatches,
  statusAfterConfirmation,
  gameAuthor,
  gameWeek,
  friendlyDay,
  friendlyNumber,
  isFriendly,
  isGameDay,
  rowGamePoints,
  playerPointsBreakdown,
  halfScores,
  leagueActivity,
  suggestCaptainPairs,
  tournamentSetup,
  tournamentGames,
  seasonLabel,
  goalMoments,
  seasonOf,
  weeksInSeason,
  expectedPercent,
  gameShare,
  leagueMean,
  draftOrder,
  draftPicks,
  type LeagueActivity,
} from '@sfl/domain';
import { opLabel } from '@shared/lib/table-query';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import {
  AUTOSAVE_MS,
  autosaveLabel,
  canAutosave,
  DEFAULT_STATISTIC_VALUES,
  EnumGameMode,
  GameLease,
  generatePlayerStatisticID,
  NewGameStore,
  scoreAfter,
  bothHalves,
  injuryOf,
  pickHalf,
  setInjury,
  halvesFixes,
  switchedHalves,
  type InjuryChoice,
  invitedAsPlayers,
} from '@features/game-edit';
import {
  EnumGameStatus,
  EnumPlayerPosition,
  gameEventViolations,
  goalkeeperViolations,
  halvesOf,
  earlierHalvesViolations,
  halvesViolations,
  HALVES_RULE_MESSAGES,
  HALVES_RULE_STEP,
  type HalvesRule,
  hasPositions,
  isHalvesSeason,
  isValidPosition,
  MVP_MEDAL_NAMES,
  MVP_MEDALS_FROM_SEASON,
  reviewLinkProblem,
  type EnumPlayerPositionDetail,
  type GameEvent,
  type GameEventKind,
  type GameKind,
  type HalfPosition,
  type StoryAuthorOption,
  type FanInput,
  type FanOption,
  type GameLook,
  type TournamentEntrants,
} from '@sfl/schemas';
import {
  FeatureService,
  type SelectFilterState,
  type SelectOption,
} from '@shared/ui/kit';
import {
  fanLabel,
  fanOfOption,
  fanOptions,
  invitedOfOption,
  inviteOptions,
  type WizardFan,
  type WizardInvited,
} from './wizard-fans';
import {
  defaultFriendlyDay,
  defaultGameDay,
  openSteps,
  wizardStepMarks,
} from './wizard-steps';
import { summarySides } from './wizard-summary';
import { goalsToPlace, orderComplete } from './goal-pool';
import { defaultHalfTime } from './goal-sequence';
import { closersOf, countToCheck, toCheckText } from './to-check';
import { WizardTodos } from './wizard-todos';
import { dayText, timeText } from '@shared/lib/dates';

export const WIZARD_STEPS = [
  'Game',
  'Captains',
  'Draft',
  'Statistics',
  'Goal order',
  'Story',
  'Media',
  'Review',
] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number] | 'Story and tags';

/** What a published game takes and what it does not, said the same everywhere (S10.226). */
const CHANGED_HERE =
  'can be changed right here: the game stays published and keeps its confirmations.';
export const CONFIRMED_TEXT =
  'The line-ups, the goals, the assists, the MVP and the goal order are confirmed by two people: to redo them, revoke the publication on the Games page.';

/** The steps with something that counts for nothing (GLOSSARY: Дополнения матча). */
export type AdditionStep = 'Game' | 'Story' | 'Media';

const POSITION_CODES = new Set<string>(Object.values(EnumPlayerPosition));
/** Checks of the halves that mean something is not entered yet, not a broken rule (S10.146). */
const HALVES_STILL_EMPTY = new Set<HalvesRule>([
  'P-01',
  'P-03',
  'P-04',
  'P-09',
]);

/** How the order of the goals is entered (board Order). */
export type OrderMode = 'From totals' | 'Live scorer';

export type StatKey =
  'goalsByFoot' | 'goalsByHead' | 'goalsByPenalty' | 'goalsByOwn' | 'assists';

export const KIND_LABEL: Record<GameEventKind, string> = {
  goal: 'Goal',
  head: 'Header',
  penalty: 'Penalty',
  own: 'Own goal',
};

/** The draft starts with the active players (GLOSSARY: Active player). */
const ACTIVE_ONLY: SelectFilterState = { active: { on: true, op: 'is' } };
const EVERYBODY = { on: false, op: 'is' } as const;

/** The place of the step "Goal order". */
const ORDER_STEP = 4;

/**
 * The state of the match wizard (S10.67), one per page: the steps read and change the same
 * store as the form of a game, so a draft is saved on the server under the lease (S10.54).
 */

@Injectable()
export class WizardState {
  readonly store = inject(NewGameStore);
  private readonly stats = inject(PlayersStatsStore);
  /** The scoring system, shared with the header of the site; the review switches it. */
  readonly rating = inject(RatingSystemStore);
  /** The system of this game: the choice from S26/27, ANCIENT before (S10.127). */
  readonly system = computed(() =>
    // Without positions there is nothing for the other one to count (S10.228)
    this.friendly()
      ? ('Ancient' as const)
      : systemOfSeason(
          this.rating.system(),
          this.game().season || seasonOf(new Date()),
        ),
  );
  /** The system of the captains in their period: a season or the career (S10.127). */
  readonly captainSystem = computed(() =>
    systemOfSeason(
      this.rating.system(),
      this.period() === 'Season'
        ? this.game().season || seasonOf(new Date())
        : 'all',
    ),
  );
  readonly lease = inject(GameLease);
  private readonly destroyRef = inject(DestroyRef);
  private readonly gameApi = inject(GameService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  /** The question "back to the games or stay and look", while it is open (S10.143). */
  private busyQuestion: MatDialogRef<ConfirmDialogComponent> | null = null;
  /** The admin chose to look through the game somebody else is editing (S10.143). */
  private looking = false;
  /** The working season of the menu (S10.103): a game is made in it, the calendar keeps to it. */
  readonly working = inject(SeasonStore);
  /** `?date=2026-01-10`: a new game opens on that Saturday (a link of a calendar). */
  private readonly address = toSignal(inject(ActivatedRoute).queryParamMap);
  private askedDay() {
    const value = this.address()?.get('date') ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const day = new Date(`${value}T00:00:00Z`);
    return isGameDay(day) ? day : null;
  }
  private readonly notify = injectNotifier();
  private readonly todos = inject(WizardTodos);
  /** The accounts a story may be signed by (S10.132), read once the Story step opens. */
  private readonly storyAuthorList = signal<StoryAuthorOption[] | null>(null);
  loadStoryAuthors() {
    if (!this.canEdit || this.storyAuthorList()) return;
    this.storyAuthorList.set([]);
    this.gameApi
      .storyAuthors()
      .pipe(catchError(() => of([])))
      .subscribe(list => this.storyAuthorList.set(list));
  }
  /** The choices of the author; the stored one stays even when it is no longer in the list. */
  readonly storyAuthorOptions = computed<SelectOption[]>(() => {
    const options = (this.storyAuthorList() ?? []).map(a => ({
      id: a.id,
      label: a.name,
    }));
    const id = this.game().storyAuthorId;
    if (id && !options.some(o => o.id === id)) {
      options.unshift({ id, label: this.game().storyAuthor || 'Former user' });
    }
    return options;
  });
  /** The name of the chosen author, for the review. */
  readonly storyAuthorName = computed(() => {
    const id = this.game().storyAuthorId;
    if (!id) return '';
    return this.storyAuthorOptions().find(o => o.id === id)?.label ?? '';
  });
  /** The tags as saved by their own route (S14.3): newer than the game the form was loaded with. */
  private readonly savedTags = signal<{ gameId: string; ids: string[] } | null>(
    null,
  );
  readonly tagIds = computed(() => {
    const saved = this.savedTags();
    return saved && saved.gameId === this.store.gameId()
      ? saved.ids
      : ((this.store.game() as { tagIds?: string[] }).tagIds ?? []);
  });
  setTagIds(gameId: string, ids: string[]) {
    this.savedTags.set({ gameId, ids });
  }

  setLook(look: GameLook) {
    this.store.updateGameFields({ look });
  }
  setStoryAuthor(id: string | null) {
    this.store.updateGameFields({ storyAuthorId: id || null });
  }
  /** Who may be chosen as a fan (S10.141), read once the Story step opens. */
  private readonly fanCandidates = signal<FanOption[] | null>(null);
  loadFanOptions() {
    if (!this.canEdit || this.fanCandidates()) return;
    this.fanCandidates.set([]);
    this.gameApi
      .fanOptions()
      .pipe(catchError(() => of([])))
      .subscribe(list => this.fanCandidates.set(list));
  }
  private readonly playing = computed(
    () => new Set(this.rows().map(r => r.playerId)),
  );
  /** The accounts of the invited players of the squads (S10.229). */
  private readonly playingInvited = computed(
    () =>
      new Set(
        this.invited()
          .filter(i => this.playing().has(i.id))
          .map(i => i.userId),
      ),
  );
  /** The fans of the game; a player put into a squad is no longer one (GLOSSARY: Болельщик). */
  readonly fans = computed<WizardFan[]>(() =>
    (this.game().fans ?? []).filter(
      (f): f is WizardFan =>
        !!f.userId &&
        !this.playingInvited().has(f.userId) &&
        (!f.playerId || !this.playing().has(f.playerId)),
    ),
  );
  readonly fanOptions = computed(() =>
    fanOptions({
      candidates: (this.fanCandidates() ?? []).filter(
        c => !this.playingInvited().has(c.userId),
      ),
      fans: this.fans(),
      playing: this.playing(),
    }),
  );
  fanLabel(fan: WizardFan) {
    return fanLabel(fan, this.fanCandidates() ?? []);
  }
  private setFans(fans: WizardFan[]) {
    this.store.updateGameFields({ fans, fanIds: fans.map(f => f.userId) });
  }
  /** Adds the fan of an option of `fanOptions`; saved with the game, like the story. */
  addFan(userId: string | null) {
    const fan = userId ? fanOfOption(userId, this.fanCandidates() ?? []) : null;
    if (!fan || this.fans().some(f => f.userId === fan.userId)) return;
    this.setFans([...this.fans(), fan]);
  }
  removeFan(fan: WizardFan) {
    this.setFans(this.fans().filter(f => f.userId !== fan.userId));
  }
  /** Writes a new fan down at once and chooses him; `done` hears whether it worked. */
  createFan(input: FanInput, done: (ok: boolean) => void = () => {}) {
    this.writeDown(input, userId => this.addFan(userId), done);
  }
  /** Who may be invited to a friendly game (S10.229): people of the site with no player. */
  readonly inviteOptions = computed(() =>
    inviteOptions(this.fanCandidates() ?? [], this.invited()),
  );
  /** Offers him in the captains and in the draft; the game gets him with his row. */
  invite(userId: string | null) {
    const person = userId
      ? invitedOfOption(userId, this.fanCandidates() ?? [])
      : null;
    if (!person || this.invited().some(i => i.id === person.id)) return;
    this.invitedHere.update(list => [...list, person]);
  }
  /** Writes a new person down, once for all the games, and invites him. */
  createInvited(input: FanInput, done: (ok: boolean) => void = () => {}) {
    this.writeDown(input, userId => this.invite(userId), done);
  }
  private writeDown(
    input: FanInput,
    choose: (userId: string) => void,
    done: (ok: boolean) => void,
  ) {
    this.gameApi.createFan(input).subscribe({
      next: person => {
        this.fanCandidates.update(list => [
          ...(list ?? []).filter(c => c.userId !== person.userId),
          person,
        ]);
        choose(person.userId);
        done(true);
      },
      error: e => {
        this.notify.error(e as never);
        done(false);
      },
    });
  }
  /** The floating note (S10.40): the same text beside every page, not only in the wizard. */
  private readonly floating = inject(GameNoteStore);
  private readonly noteOfGame = computed(() => {
    const { id, season, number, staffNote, kornatovskyNote } = this.game();
    const day = this.pickedDay();
    // The page of the note is of a Saturday of the league
    return id && season && number && day && !this.friendly()
      ? {
          season,
          number,
          day: day.toISOString().slice(0, 10),
          note: staffNote ?? '',
          review: kornatovskyNote ?? '',
        }
      : null;
  });
  readonly canFloatNote = computed(
    () =>
      this.canEdit &&
      this.features.isOn('FF_ADMIN_PAGE_PROCESS') &&
      !!this.noteOfGame(),
  );
  floatNote() {
    const note = this.noteOfGame();
    if (note) this.floating.start(note);
  }
  /** `?step=` is read once, when the game is loaded. */
  private stepAsked = false;
  private readonly auth = inject(AuthService);
  /** Without the right to edit the person reads the game, asks, answers and votes (S10.157). */
  readonly canEdit = this.auth.can('games.edit');
  private readonly activity = signal<LeagueActivity>(
    leagueActivity([], new Date()),
  );

  private readonly features = inject(FeatureService);
  // The steps are fixed while the wizard is open: a flag that moves would shift the step under the hands
  // eslint-disable-next-line no-restricted-syntax
  private readonly mediaOn = this.features.isOn('FF_ADMIN_WIZARD_MEDIA');
  /** The tags live on the step of the story: its name tells it (S14.3). */
  // eslint-disable-next-line no-restricted-syntax
  private readonly tagsOn = this.features.isOn('FF_ADMIN_WIZARD_TAGS');
  /** The step Media (S15.8) stands before the review; without its flag there is none. */
  readonly steps: readonly WizardStep[] = WIZARD_STEPS.filter(
    step => step !== 'Media' || this.mediaOn,
  ).map(step => (step === 'Story' && this.tagsOn ? 'Story and tags' : step));
  /** Photos and videos of the game, once the step Media has read them. */
  readonly mediaCount = signal(0);
  readonly kindLabel = KIND_LABEL;
  /** Goals to the rivals, then the assists, then the goals into the own net (a block each). */
  readonly fields = [
    {
      key: 'goalsByFoot',
      short: 'Foot',
      label: 'Goals',
      one: 'goal',
      icon: 'goal',
      group: 'g-goals',
    },
    {
      key: 'goalsByHead',
      short: 'Head',
      label: 'Headers',
      one: 'header',
      icon: 'goal-head',
      group: 'g-goals',
    },
    {
      key: 'goalsByPenalty',
      short: 'Penalty',
      label: 'Penalties',
      one: 'penalty',
      icon: 'penalty',
      group: 'g-goals',
    },
    {
      key: 'assists',
      short: 'Assists',
      label: 'Assists',
      one: 'assist',
      icon: 'assist',
      group: 'g-assist',
    },
    {
      key: 'goalsByOwn',
      short: 'Own goal',
      label: 'Own goals',
      one: 'own goal',
      icon: 'own-goal',
      group: 'g-own',
    },
  ] as const;
  /** The points of each action in a game (GLOSSARY: points of a player). */
  readonly legend = [
    'goal +1',
    'header +2',
    'penalty +1',
    'own goal −1',
    'assist +1',
  ] as const;
  readonly sorts = ['Name', 'Points'] as const;
  /** The season of a player of the draft as chips with the icons of the metrics (S10.127). */
  readonly statChips = draftStatChips;

  readonly step = signal(0);
  readonly periods = ['Season', 'Career'] as const;
  readonly period = signal<'Season' | 'Career'>('Career');
  /** The step after this one; a skipped week goes from the date straight to the review. */
  readonly next = computed(() =>
    this.skipped() && this.step() === 0
      ? this.steps.length - 1
      : Math.min(
          this.step() + (this.isHidden(this.step() + 1) ? 2 : 1),
          this.steps.length - 1,
        ),
  );
  readonly previous = computed(
    () => this.step() - (this.isHidden(this.step() - 1) ? 2 : 1),
  );
  /** A friendly game has no goal order, so it has no such step (S10.228). */
  isHidden(step: number) {
    return step === ORDER_STEP && this.friendly();
  }
  /** The number a step is shown with. */
  numberOf(step: number) {
    return step > ORDER_STEP && this.isHidden(ORDER_STEP) ? step : step + 1;
  }

  readonly game = this.store.game;
  /** A friendly game: any day, no positions, one person publishes it (GLOSSARY: Дружеская игра). */
  readonly friendly = computed(() => isFriendly(this.game()));
  /** The kind is chosen before the game is created and stays (S10.227). */
  readonly kindOpen = computed(() => !this.game().id && !this.locked());
  readonly friendlyOn = computed(
    () => this.features.isOn('FF_ADMIN_WIZARD_FRIENDLY') || this.friendly(),
  );
  readonly teams = this.store.teamsEntities;
  /** The people invited in this page (S10.229): the game keeps only those put into a squad. */
  private readonly invitedHere = signal<readonly WizardInvited[]>([]);
  readonly invited = computed<WizardInvited[]>(() => {
    if (!this.friendly()) return [];
    const stored = (this.game().invited ?? []).flatMap(i =>
      i.userId
        ? [
            {
              ...i,
              userId: i.userId,
              // The staff sees the whole name, the answer of a game has the public one
              name:
                this.fanCandidates()?.find(c => c.userId === i.userId)?.label ??
                i.name,
            },
          ]
        : [],
    );
    return [
      ...stored,
      ...this.invitedHere().filter(i => !stored.some(s => s.id === i.id)),
    ];
  });
  isInvited(playerId: string) {
    return this.invited().some(i => i.id === playerId);
  }
  /** The players of the league, and after them the invited ones of a friendly game. */
  readonly players = computed<TPlayerFinal[]>(() => {
    const league = this.store.playersEntities();
    const invited = this.invited();
    return invited.length ? [...league, ...invitedAsPlayers(invited)] : league;
  });
  readonly rows = this.store.statisticsEntities;
  /** Who can be marked on a photo of the game (S15.24); a dual player has two rows. */
  readonly squadToMark = computed(() => {
    const players = new Map(this.players().map(p => [p.id, p]));
    // A photo is marked with players of the league: an invited one has no page (S10.229)
    const invited = new Set(this.invited().map(i => i.id));
    const ids = new Set(this.rows().map(r => r.playerId));
    return [...ids]
      .filter(id => !invited.has(id))
      .map(id => {
        const player = players.get(id);
        return {
          id,
          label: this.nameOf(id),
          nickname: player ? adminNickname(player) : '',
        };
      });
  });
  /** Anybody of the league can be on a photo: a guest, a friend, an injured player (S15.27). */
  readonly everybodyToMark = computed(() =>
    playerOptions(offeredPlayers(this.store.playersEntities()), {
      activity: this.activity(),
      recent: 'active',
    }),
  );
  readonly events = computed<GameEvent[]>(() => this.game().events ?? []);

  readonly summary = computed(() =>
    summarySides(
      this.teams().map(t => ({
        ...t,
        name: this.teamName(t.id),
        captainId: this.captainOf(t.id),
      })),
      this.rows(),
      this.events(),
    ),
  );
  /**
   * Points of each row, of each team and of the game in the chosen scoring system
   * (GLOSSARY: Очки игрока, Новая система счёта): Ancient — the points of the player,
   * Positional — plus the bonus of the position: for the whole game before S26/27, for each
   * half from S26/27 (docs/specs/halves.md). The domain counts it (`playerPointsBreakdown`);
   * a row of a player who switched team gets the halves of its own team.
   */
  readonly points = computed(() => {
    const positional = this.system() === 'Positional';
    const events = this.events();
    const { season, halfTimeAfter } = this.game();
    const input = {
      season,
      halfTimeAfter,
      events,
      teams: this.teams(),
      statistics: this.rows(),
    };
    const breakdowns = new Map<
      string,
      ReturnType<typeof playerPointsBreakdown>
    >();
    const rows = new Map<
      string,
      { base: number; bonus: number; points: number }
    >();
    const teams = new Map<string, Record<string, number>>();
    let game = 0;
    for (const r of this.rows()) {
      // ANCIENT knows no own goals (owner 2026-12-22)
      const base = rowGamePoints(r, input, positional);
      let bonus = 0;
      if (positional) {
        if (!breakdowns.has(r.playerId)) {
          breakdowns.set(r.playerId, playerPointsBreakdown(input, r.playerId));
        }
        for (const line of breakdowns.get(r.playerId)!.positional.lines) {
          if (line.kind === 'half' && line.teamId === r.teamId)
            bonus += line.points;
          if (line.kind === 'game' && !r.isDual) bonus += line.points;
        }
      }
      const points = base + bonus;
      rows.set(r.id, { base, bonus, points });
      const total = teams.get(r.teamId) ?? { points: 0 };
      for (const f of this.fields)
        total[f.key] = (total[f.key] ?? 0) + (r[f.key] ?? 0);
      total['points'] += points;
      teams.set(r.teamId, total);
      game += points;
    }
    return { positional, rows, teams, game };
  });
  /** The game is counted by halves: S26/27 and later (docs/specs/halves.md). */
  readonly byHalves = computed(
    () => !this.friendly() && isHalvesSeason(this.game().season),
  );
  /** Positions exist from S26/27 only (S10.127): before it they are not entered nor shown. */
  readonly hasPositions = computed(
    () => !this.friendly() && hasPositions(this.game().season),
  );
  /** The breakdown of the points of a player, line by line, for the Review (S10.107). */
  breakdownOf(playerId: string) {
    const { season, halfTimeAfter } = this.game();
    return playerPointsBreakdown(
      {
        season,
        halfTimeAfter,
        events: this.events(),
        teams: this.teams(),
        statistics: this.rows(),
      },
      playerId,
    );
  }
  readonly crumb = computed(() => {
    const { id, number, season } = this.game();
    return id && number && season
      ? `${gameName(number)} · ${seasonLabel(season)}`
      : 'New game';
  });
  /** "S26/27", or a dash until the day is picked. */
  readonly seasonOfGame = computed(() => {
    const { season } = this.game();
    return season ? seasonLabel(season) : '—';
  });
  readonly title = computed(() => {
    const { number, season } = this.game();
    return number && season
      ? `${gameName(number)} · season ${seasonLabel(season)}`
      : 'New game';
  });

  /** The chips "is / is not" of the draft (S10.84): the rare players (no game in six months) are hidden until asked for. */
  readonly playerFilters = signal<SelectFilterState>(ACTIVE_ONLY);
  /** The rare players are in the list: the same choice as the chip "Active", in plain words. */
  readonly showRare = computed(() => {
    const { active } = this.playerFilters();
    return !active?.on || active.op === 'isNot';
  });
  toggleRare() {
    const active = this.showRare() ? ACTIVE_ONLY['active'] : EVERYBODY;
    this.playerFilters.update(s => ({ ...s, active }));
  }
  readonly free = computed(() => {
    const taken = new Set(this.rows().map(r => r.playerId));
    // Invited once and a player since: the same person is not offered twice (S10.229)
    this.invited().forEach(i => i.playerId && taken.add(i.playerId));
    return offeredPlayers(this.players()).filter(p => !taken.has(p.id));
  });
  /** Without any history nobody can be called rare: then everyone is shown. */
  private readonly hasHistory = computed(() => this.activity().active.size > 0);
  /** «New» says who is new today, so an old game does not show it (S10.46). */
  readonly showsNew = computed(() => {
    const now = seasonOf(new Date());
    return (this.game().season || now) >= now;
  });
  /** A player may be added to the league without leaving the draft (S10.46). */
  readonly canAddPlayer = computed(
    () =>
      this.auth.can('players.edit') &&
      this.features.isOn('FF_ADMIN_PAGE_NEW_PLAYER'),
  );
  /** The nickname typed in the search goes into the window; not a number, not one of the league. */
  readonly nicknameToAdd = computed(() => {
    const typed = this.query().trim();
    const known = this.players().some(
      p => adminNickname(p).toLocaleLowerCase() === typed.toLocaleLowerCase(),
    );
    return /\p{L}/u.test(typed) && !known ? typed : '';
  });
  /** He has not played lately, so he is "rare": the draft shows him anyway, found by the search. */
  offerAdded(called: string) {
    this.entrantsApi
      .find()
      .pipe(toResult(), takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if (!result.ok) {
          this.notify.fail(
            `${called} is in the league, but the list was not loaded: open the page again`,
          );
          return;
        }
        this.store.initEntityPlayers(result.value);
        // The mark «New» comes with the statistics
        this.stats.load();
        this.playerFilters.set({ active: EVERYBODY });
        this.pos.set([]);
        this.query.set(called);
      });
  }
  /** An invited player is chosen for this very game: no filter calls him rare (S10.229). */
  private readonly activityHere = computed(() => {
    const activity = this.activity();
    const ids = this.invited().map(i => i.id);
    if (!ids.length) return activity;
    return {
      ...activity,
      active: new Set([...activity.active, ...ids]),
      recentCaptains: new Set([...activity.recentCaptains, ...ids]),
    };
  });
  readonly rareCount = computed(() =>
    this.hasHistory()
      ? this.free().filter(p => !this.activityHere().active.has(p.id)).length
      : 0,
  );
  // The smart search of the draft: reset after every pick
  readonly query = signal('');
  /** The positions of the filter (S10.113, S10.84): roles (`DEF`), codes of a side (`DS`), `None`; empty is all. */
  readonly pos = signal<readonly string[]>([]);
  readonly sortBy = signal<'Name' | 'Points'>('Name');
  /** The panel of the filters, behind the icon next to the search (owner 2026-12-20). */
  readonly filtersOpen = signal(false);
  /**
   * The filters of the panel in words, without the usual "Active is": the icon carries a dot and
   * says them even when the panel is closed.
   */
  readonly panelFilters = computed(() => [
    ...PLAYER_FILTERS.filter(f => {
      const choice = this.playerFilters()[f.key];
      return choice?.on && !(f.key === 'active' && choice.op === 'is');
    }).map(f => `${f.label} ${opLabel(this.playerFilters()[f.key].op)}`),
    ...(this.hasPositions() ? this.pos() : []),
  ]);
  readonly panelFilterOn = computed(() => this.panelFilters().length > 0);
  toggleSort() {
    this.sortBy.update(s => (s === 'Name' ? 'Points' : 'Name'));
  }
  readonly filtersOn = computed(
    () =>
      !!this.query().trim() || this.panelFilterOn() || this.sortBy() !== 'Name',
  );
  /** The free players found by the search, before the position filter: the chips count them. */
  private readonly found = computed(() => {
    const byId = new Map(this.stats.playersEntities().map(p => [p.id, p]));
    return draftPool(
      this.free().map(p => ({
        ...p,
        newcomer: (byId.get(p.id) as { newcomer?: boolean } | undefined)
          ?.newcomer,
        metadata:
          (byId.get(p.id) as { metadata?: unknown } | undefined)?.metadata ??
          (p as { metadata?: unknown }).metadata,
      })),
      {
        activity: this.activityHere(),
        system: this.system(),
        season: String(this.game().season || seasonOf(new Date())),
        filters: this.playerFilters(),
        query: this.query(),
        sort: this.sortBy() === 'Points' ? 'points' : 'name',
      },
    );
  });
  readonly posCounts = computed(() => positionCounts(this.found()));
  /** The free players with their season (numbers from the statistics of the league). */
  readonly pool = computed(() => {
    // No positions before S26/27 (S10.127): the filter of a later season does not narrow
    const rows = byPositions(
      this.found(),
      this.hasPositions() ? this.pos() : [],
    );
    const ids = new Set(this.invited().map(i => i.id));
    if (!ids.size) return rows;
    // Just invited, so he is the one to be picked: first, not lost among the names (S10.229)
    return [
      ...rows.filter(r => ids.has(r.id)),
      ...rows.filter(r => !ids.has(r.id)),
    ];
  });
  /** The team with fewer players picks next; on a tie the first one. */
  readonly nextTeam = computed(() => {
    const [a, b] = this.teams();
    if (!a || !b) return a ?? null;
    return this.rowsOf(b.id).length < this.rowsOf(a.id).length ? b : a;
  });
  readonly withoutPosition = computed(() =>
    this.rows().filter(r => this.missesPosition(r)),
  );
  /**
   * The checks of the halves before the publication (P-01…P-09, docs/specs/halves.md);
   * needed in every season (S10.225). A missing position (P-03) has its own line.
   */
  readonly halvesProblems = computed(() => {
    const rows = this.rows();
    // Before S26/27 only the game and the transfer players (S10.118, S10.225)
    const check = this.byHalves() ? halvesViolations : earlierHalvesViolations;
    return check({
      halfTimeAfter: this.game().halfTimeAfter,
      goals: rows.reduce(
        (n, r) =>
          n +
          r.goalsByFoot +
          r.goalsByHead +
          r.goalsByPenalty +
          (r.goalsByOwn ?? 0),
        0,
      ),
      // Only a complete order is saved (S10.27), so only it counts (P-09, S10.114)
      orderedGoals: this.orderDone() ? this.events().length : 0,
      statistics: rows,
    }).filter(
      v =>
        v.rule !== 'P-03' &&
        // A friendly game has no half-time and no order: only the half of a transfer is left
        (!this.friendly() || !!v.playerId),
    );
  });
  /**
   * Two goalkeepers (P-10, S10.130): from S26/27 each team has exactly one in each half.
   * Before S26/27 there are no positions, so nothing to check.
   */
  readonly goalkeeperProblems = computed(() =>
    this.byHalves()
      ? goalkeeperViolations(
          this.teams().map(t => t.id),
          this.rows(),
        )
      : [],
  );
  /** "Red: no goalkeeper in the 2nd half", for the step and the review. */
  goalkeeperText(v: { teamId?: string; half?: 1 | 2; count?: number }) {
    const half = v.half === 1 ? '1st' : '2nd';
    return `${this.teamName(v.teamId ?? '')}: ${
      v.count ? `${v.count} goalkeepers` : 'no goalkeeper'
    } in the ${half} half`;
  }
  /** A game with goals needs all of its order (P-09, S10.114, S10.225): it is missing. */
  readonly orderRequired = computed(() =>
    this.halvesProblems().some(v => v.rule === 'P-09'),
  );
  readonly scores = computed(() => scoreAfter(this.events(), this.teamIds()));
  /** "1 : 0" before goal i (after = false) or after it. */
  scoreText(i: number, after: boolean) {
    const s = after ? this.scores()[i] : (this.scores()[i - 1] ?? [0, 0]);
    return s ? `${s[0]} : ${s[1]}` : '0 : 0';
  }
  readonly orderProblems = computed(() =>
    gameEventViolations({
      teams: this.teams(),
      statistics: this.rows(),
      events: this.events(),
    }),
  );
  /** First and winning goal (GLOSSARY): the first at once, the winning one only from a complete order. */
  readonly goalMoments = computed(() => {
    const m = goalMoments(this.events(), this.teamIds());
    return { first: m.first, winning: this.orderDone() ? m.winning : null };
  });
  /** The marks of a goal: the only goal of a 1:0 is both the first and the winning one. */
  momentsOf(index: number) {
    const m = this.goalMoments();
    return [
      ...(m.first === index ? ['First goal'] : []),
      ...(m.winning === index ? ['Winning goal'] : []),
    ];
  }
  /** Real mistakes of the order (a wrong team, a goal the totals do not have), not the goals left. */
  readonly orderErrors = computed(() =>
    this.orderProblems().filter(v => /^events\.\d+\./.test(v.path)),
  );
  /** All placed, or no order at all: only such an order is saved (S10.27: all or none). */
  readonly orderDone = computed(() =>
    orderComplete(this.rows(), this.events(), this.teamIds()),
  );
  /**
   * "From totals" places the goals of the statistics; "Live scorer" adds each goal as it
   * happens and the totals follow. The order is required, so there is no skipping (S10.225).
   */
  readonly orderModes = computed<readonly OrderMode[]>(() => {
    const modes: OrderMode[] = ['From totals'];
    // Kept for later: goals are entered after the game (S10.224)
    if (this.features.isOn('FF_ADMIN_WIZARD_LIVE_SCORER')) {
      modes.push('Live scorer');
    }
    return modes;
  });
  readonly orderMode = signal<OrderMode>('From totals');
  readonly toPlace = computed(() =>
    goalsToPlace(this.rows(), this.events(), this.teamIds()),
  );
  /**
   * The checks before publishing (board Review, S10.146): what was found, a broken rule apart
   * from what is still empty, and the step that fixes it. The toolbar shows them as one state.
   */
  readonly checks = computed((): WizardCheck[] => {
    const teams = this.teams();
    const captainsOf = (id: string) =>
      this.rows().filter(r => r.teamId === id && r.isCaptain);
    const names = (ids: readonly string[]) =>
      ids.length > 2
        ? `${ids
            .slice(0, 2)
            .map(id => this.nameOf(id))
            .join(', ')} and ${ids.length - 2} more`
        : ids.map(id => this.nameOf(id)).join(' and ');
    const state = (ok: boolean, broken = false): CheckState =>
      broken ? 'error' : ok ? 'ok' : 'pending';
    const squads =
      teams.length === 2 && teams.every(t => this.rowsOf(t.id).length > 0);
    const captains =
      teams.length === 2 && teams.every(t => captainsOf(t.id).length === 1);
    const twoCaptains = teams.some(t => captainsOf(t.id).length > 1);
    const { number, season } = this.game();
    const mvpRows = this.rows().filter(r => r.isMVP || r.mvpPlace);
    const placeOf = (id: string) =>
      mvpRows.find(r => r.playerId === id && r.mvpPlace)?.mvpPlace ?? null;
    // Gold first; from S26/27 an MVP without a medal says so (S10.101)
    const mvpIds = [...new Set(mvpRows.map(r => r.playerId))].sort(
      (a, b) => (placeOf(a) ?? 9) - (placeOf(b) ?? 9),
    );
    const mvpText = (id: string) => {
      const place = placeOf(id);
      if (place) return `${MVP_MEDAL_NAMES[place]} ${this.nameOf(id)}`;
      return this.medals()
        ? `${this.nameOf(id)}: no medal yet`
        : this.nameOf(id);
    };
    const keepers = this.goalkeeperProblems();
    // The missing order has its own item
    const halves = this.halvesProblems().filter(v => v.rule !== 'P-09');
    const out: WizardCheck[] = this.otherBlockers().map((text, i) => ({
      id: `blocker-${i}`,
      text,
      hint: 'The game cannot be saved until it is fixed',
      state: 'error' as const,
      optional: false,
      step: this.saveProblem().step,
    }));
    if (this.badDate())
      out.push({
        id: 'date',
        text: 'The date of the game',
        hint: this.friendly()
          ? 'The saved date is a Saturday, a day of the league: pick it again'
          : 'The saved date is not a Saturday of the season: pick it again',
        state: 'error',
        optional: false,
        step: 0,
      });
    if (this.linkProblem())
      out.push({
        id: 'link',
        text: 'The link to the record',
        hint: this.linkProblem()!,
        state: 'error',
        optional: false,
        step: 0,
      });
    out.push(
      {
        id: 'number',
        text: this.friendly()
          ? 'A day and a season'
          : 'A game number and a season',
        state: state(!!number && !!season),
        hint:
          number && season
            ? `${gameName(number)} · ${seasonLabel(season)}`
            : 'From the date',
        optional: false,
        step: 0,
      },
      {
        id: 'captains',
        text: 'One captain in each team',
        state: state(captains, twoCaptains),
        hint: captains
          ? names(teams.map(t => captainsOf(t.id)[0].playerId))
          : twoCaptains
            ? 'A team has two captains: keep one'
            : 'A captain leads the team and picks first',
        optional: false,
        step: 1,
      },
      {
        id: 'squads',
        text: 'Both teams have players',
        state: state(squads),
        hint: teams
          .map(t => `${this.teamName(t.id)} ${this.rowsOf(t.id).length}`)
          .join(' · '),
        optional: false,
        step: 2,
      },
    );
    // Positions exist from S26/27 only (S10.127)
    if (this.hasPositions())
      out.push(
        {
          id: 'positions',
          text: 'Every player has a position',
          state: state(
            this.rows().length > 0 && this.withoutPosition().length === 0,
          ),
          hint: this.withoutPosition().length
            ? `${names(this.withoutPosition().map(r => r.playerId))} without one`
            : 'A published game needs a position for every player',
          optional: false,
          step: 3,
        },
        // Two goalkeepers (P-10, S10.130): one in each team in each half; two in one is a broken rule
        {
          id: 'goalkeepers',
          text: 'One goalkeeper in each team, each half',
          state: state(
            keepers.length === 0,
            keepers.some(v => (v.count ?? 0) > 1),
          ),
          hint: keepers.length
            ? keepers
                .slice(0, 2)
                .map(v => this.goalkeeperText(v))
                .join(' · ')
            : 'Two goalkeepers in the game, in both halves',
          optional: false,
          step: 3,
        },
      );
    if (this.scoreCheckOn() || this.scoreWritten()) {
      const differ = this.scoreMismatches();
      out.push({
        id: 'score',
        text: 'The final score',
        state: state(this.scoreWritten() && !differ.length, differ.length > 0),
        hint: differ.length
          ? differ
              .map(
                m =>
                  `${this.teamName(m.teamId)}: statistics ${m.table}, final score ${m.written}`,
              )
              .join(' · ')
          : this.scoreWritten()
            ? 'The same as the score of the statistics'
            : 'Optional: write it on the statistics step to check the table',
        optional: !this.scoreWritten(),
        step: 3,
      });
    }
    if (!this.friendly())
      out.push({
        id: 'order',
        text: 'The goal order',
        state: state(
          this.orderDone() && !this.orderRequired(),
          this.orderErrors().length > 0,
        ),
        hint: this.orderErrors().length
          ? 'The order has a goal the statistics do not have'
          : this.orderRequired() && !this.events().length
            ? 'Required: the score of each half comes from the goal order'
            : !this.orderDone()
              ? 'The goal order is not complete: it is saved once every goal and assist is placed'
              : this.events().length
                ? `All ${this.events().length} goals placed`
                : 'The game has no goals',
        optional: false,
        step: 4,
      });
    // The half-time (S10.104, S10.225) and who played which half; what is not entered yet waits
    if (!this.friendly() || halves.length)
      out.push({
        id: 'halves',
        text: 'The halves',
        state: state(
          halves.length === 0,
          halves.some(v => !HALVES_STILL_EMPTY.has(v.rule)),
        ),
        hint: halves.length
          ? halves
              .slice(0, 2)
              .map(
                v =>
                  (v.playerId ? `${this.nameOf(v.playerId)}: ` : '') +
                  HALVES_RULE_MESSAGES[v.rule],
              )
              .join(' · ')
          : 'The half-time is marked, every half has its players',
        optional: false,
        step: halves.some(v => HALVES_RULE_STEP[v.rule] === 'order') ? 4 : 3,
      });
    out.push(
      {
        id: 'mvp',
        text: 'MVP',
        state: state(mvpIds.length > 0),
        hint: mvpIds.length
          ? `${mvpIds.length} · ${mvpIds.map(mvpText).join(', ')}`
          : this.medals()
            ? 'Required from S26/27: give a medal to one player at least'
            : 'Optional: nobody is MVP in this game',
        optional: !this.medals(),
        step: 3,
      },
      {
        id: 'story',
        text: 'The story',
        state: state(!!this.game().description?.trim()),
        hint: this.game().description?.trim()
          ? this.storyAuthorName()
            ? `Written by ${this.storyAuthorName()}`
            : 'Written, not signed'
          : 'Optional: the game page shows no story',
        optional: true,
        step: 5,
      },
    );
    return out;
  });
  /** The checks as one state, for the icon of the toolbar (S10.146). */
  readonly checksState = computed(() => checksStatus(this.checks()));
  /** Required items that are not done. */
  readonly requiredLeft = computed(() =>
    this.checks().filter(c => !c.optional && c.state !== 'ok'),
  );
  /** What keeps the game from the vote: one count for the menu, the steps, the review and Confirm (S10.157). */
  readonly toCheck = computed(() =>
    countToCheck(this.requiredLeft().length, this.todos.items()),
  );
  /** What is left on a step: its required items and the questions and comments about it. */
  leftOnStep(step: number) {
    return (
      this.requiredLeft().filter(c => c.step === step).length +
      this.todos.openOnStep(step)
    );
  }
  /** The numbers of the game as publishing will count them; null while the squads are incomplete. */
  private readonly metadata = computed(() => {
    try {
      return calculateGameMetadata({
        teams: this.teams(),
        statistics: this.rows() as never,
        events: this.orderDone() ? this.events() : undefined,
        season: this.game().season,
        halfTimeAfter: this.game().halfTimeAfter,
      });
    } catch {
      return null;
    }
  });
  // ---- the final score written down against the table (GLOSSARY: Сверка счёта, S10.85)
  private readonly scoreCheckOn = computed(() =>
    this.features.isOn('FF_ADMIN_WIZARD_SCORE_CHECK'),
  );
  private readonly scoreWritten = computed(
    () => this.game().finalScore?.some(n => n !== null) ?? false,
  );
  private readonly scoreMismatches = computed(() =>
    scoreMismatches({
      teams: this.teams(),
      statistics: this.rows(),
      events: this.events(),
      finalScore: this.game().finalScore,
    }),
  );
  /** Each team with the score of its table and the written one. */
  readonly scoreSides = computed(() =>
    this.summary().sides.map((side, i) => {
      const written = this.game().finalScore?.[i] ?? null;
      return {
        id: side.id,
        name: side.name,
        color: side.color,
        table: side.goals,
        written,
        differs: this.scoreMismatches().some(m => m.teamId === side.id),
      };
    }),
  );
  /** Empty: the team is not checked. What is not a score is not taken. */
  setFinalScore(place: number, value: string) {
    const text = value.trim();
    if (text && !/^\d{1,2}$/.test(text)) return;
    const next = [0, 1].map(i =>
      i === place
        ? text
          ? Number(text)
          : null
        : (this.game().finalScore?.[i] ?? null),
    );
    this.store.updateGameFields({
      finalScore: next.some(n => n !== null) ? next : null,
    });
  }
  /** Some goal, own goal or assist is entered; a 0:0 game has none. */
  readonly hasScoring = computed(() =>
    this.rows().some(
      r =>
        r.goalsByFoot +
          r.goalsByHead +
          r.goalsByPenalty +
          r.goalsByOwn +
          r.assists >
        0,
    ),
  );
  /** From the season S26/27 an MVP gets a medal: gold, silver or bronze (S10.101). */
  readonly medals = computed(
    () => (this.game().season ?? 0) >= MVP_MEDALS_FROM_SEASON,
  );
  readonly medalNames = MVP_MEDAL_NAMES;
  /** The leaders by goals and by assists: a hint for the organiser, not an MVP (owner 2026-12-18). */
  readonly mvpHints = computed(() => {
    const m = this.metadata();
    const out = new Map<string, string>();
    for (const id of m?.mvpByAssistsIds ?? []) out.set(id, 'leader by assists');
    for (const id of m?.mvpByGoalsIds ?? []) out.set(id, 'leader by goals');
    return out;
  });
  /** A tick gives or takes the MVP of the player; there may be any number of them. */
  tickMvp(row: TPlayerStatisticFinal) {
    this.store.toggleIsMVP(row);
  }

  /**
   * What publishing changes, one line in the hint of Confirm (S10.146): the players, the
   * plus-minus of the teams, the MVPs.
   */
  readonly publishEffect = computed(() => {
    if (this.friendly()) return 'No number of the league changes';
    const [a, b] = this.summary().score;
    const d = a - b;
    const sign = (x: number) => (x > 0 ? `+${x}` : x < 0 ? `−${-x}` : '0');
    const players = new Set(this.rows().map(r => r.playerId)).size;
    const mvps = new Set(
      this.rows()
        .filter(r => r.isMVP || r.mvpPlace)
        .map(r => r.playerId),
    ).size;
    return `${players} players get a game · plus-minus ${sign(d)} / ${sign(-d)} · ${mvps} MVP`;
  });
  /** The league mean of the system: it changes with the players, not with a row of the game. */
  private readonly forecastMean = computed(() =>
    leagueMean(
      knownForms(
        this.stats.playersEntities(),
        this.game().season,
        this.system(),
      ),
    ),
  );
  /** The players by id, so a row finds its numbers without a scan of everybody. */
  private readonly statsById = computed(
    () => new Map(this.stats.playersEntities().map(p => [p.id, p])),
  );
  /**
   * The forecast of the squads (GLOSSARY: Прогноз, S10.147): the strength of each player by the
   * previous season and this one (S10.236), his share of this game; none until both squads exist. A
   * published game shows the forecast stored at its publication.
   */
  readonly chance = computed(() => {
    const [first, second] = this.teams();
    if (!first || !second || this.friendly()) return null;
    if (!this.rowsOf(first.id).length || !this.rowsOf(second.id).length)
      return null;
    const system = this.system();
    const key = system === 'Positional' ? 'positional' : 'ancient';
    // The seasons of today have a published game in them: its snapshot does not (S10.148)
    const stored = this.published()
      ? this.game().metadata?.forecast?.[key]
      : undefined;
    if (stored) return { a: stored.expected[0], b: stored.expected[1] };
    const byId = this.statsById();
    const players = this.rows().map(r => ({
      teamId: r.teamId,
      form: knownForm(
        byId.get(r.playerId) ?? r.playerData,
        this.game().season,
        system,
      ),
      share: gameShare(r, key),
    }));
    const [a, b] = expectedPercent(
      players,
      [first.id, second.id],
      this.forecastMean(),
      key,
    );
    return { a, b };
  });
  readonly skipped = computed(
    () => this.game().status === EnumGameStatus.Skipped,
  );
  readonly linkProblem = computed(() =>
    reviewLinkProblem(this.game().kornatovskyLink ?? ''),
  );
  /** Only a saved game can have a wrong date; a new one simply has none picked yet. */
  readonly badDate = computed(() => !!this.game().id && !this.pickedDay());
  readonly marks = computed(() => {
    const teams = this.teams();
    return wizardStepMarks({
      skipped: this.skipped(),
      dated: !!this.pickedDay() && !!this.game().number && !!this.game().season,
      badDate: this.badDate(),
      linkProblem: this.linkProblem(),
      captains: teams.map(
        t => this.rowsOf(t.id).filter(r => r.isCaptain).length,
      ),
      squads: teams.map(t => this.rowsOf(t.id).length),
      withoutPosition: this.withoutPosition().length,
      goalkeeperProblems: this.goalkeeperProblems().length,
      hasScoring: this.hasScoring(),
      goals: this.orderDone() ? this.events().length : 0,
      noOrder: this.friendly(),
      orderProblems: this.orderErrors().length,
      story: !!this.game().description?.trim(),
      ...(this.mediaOn ? { media: this.mediaCount() > 0 } : null),
    });
  });

  /** The steps that can be opened: each one after the steps before it are done. */
  readonly open = computed(() =>
    openSteps(this.marks(), this.skipped()).map(
      (open, i) => open && !this.isHidden(i),
    ),
  );
  /** What the closed next step waits for, said under the Next button. */
  readonly waitsFor = computed(() => {
    const next = this.next();
    if (next === this.step() || this.open()[next]) return null;
    if (this.skipped()) return 'A skipped week has no squads: go to the review';
    const first = this.marks().findIndex(m => m !== 'ok');
    return `Finish the step ${this.numberOf(first)} · ${this.steps[first]} first`;
  });
  /** Opens the step of an item to check, or the last open one on the way to it. */
  openStep(step: number) {
    const open = this.open();
    while (step > 0 && !open[step]) step -= 1;
    this.go(step);
  }

  /**
   * Opens a step if the steps before it are done. A move to another step saves the game when
   * it can be saved (S10.126): a saved game at once, without the pause of the autosave; a new
   * game is created and opened on that step.
   */
  go(step: number) {
    if (!this.open()[step]) return;
    if (step !== this.step()) this.saveOnMove(step);
    this.step.set(step);
  }

  private saveOnMove(step: number) {
    if (this.game().id) {
      if (this.mayAutosave()) this.send();
      return;
    }
    if (!this.canSave()) return;
    this.store.saveGame({
      query: { step },
      onCreated: g => {
        // The wizard of the created game is another page: nothing is lost on the way
        this.leaveFreely = true;
        return this.todos.sendPending(g.id!);
      },
    });
  }

  /** The metadata of a captain in the chosen period; null without his history. */
  private captainMeta(playerId: string) {
    const p =
      this.stats.playersEntities().find(x => x.id === playerId) ??
      this.players().find(x => x.id === playerId);
    if (!p) return null;
    const key =
      this.period() === 'Season' ? String(this.game().season) : ALL_TIME;
    const m = seasonMetadata(p, key);
    return m && Array.isArray(m.captainedGamesIds) ? m : null;
  }
  private pictureOf(id: string) {
    const player = this.players().find(p => p.id === id);
    return player ? pictureOf(player) : null;
  }
  /** The cards stand in the order of the draft: the first team of the game picks first. */
  readonly captainViews = computed(() =>
    this.teams().map((team, place) => {
      const id = this.captainOf(team.id);
      const name = id ? this.nameOf(id) : '';
      const player = this.players().find(p => p.id === id);
      // The card of a team is called by its colour: the captain is shown inside it
      const colour = teamColorLabel(team.color, place);
      // The first team of the game drafts first (GLOSSARY: Драфт)
      const first = place === 0;
      if (!id) return { team, colour, first, captain: null };
      const m = this.captainMeta(id);
      const rec = m ? captainRecord(m, this.captainSystem()) : null;
      return {
        team,
        colour,
        first,
        captain: {
          id,
          name,
          ini: player ? lettersOf(player) : initials(name),
          picture: this.pictureOf(id),
          rec: rec && rec.games > 0 ? rec : null,
        },
      };
    }),
  );
  readonly canSave = computed(
    () =>
      !this.store.saving() &&
      this.lease.state() !== 'busy' &&
      !!this.game().number &&
      !!this.game().season &&
      !this.takenGame() &&
      !this.linkProblem() &&
      this.store.errors().size === 0,
  );

  constructor() {
    // Who played and who captained in the last six months: the games of this year and the
    // years around it (the season is named by the year it ends, S10.82; data not checked yet)
    const year = new Date().getFullYear();
    forkJoin(
      [year - 1, year, year + 1].map(season =>
        this.gameApi.find({ season }).pipe(catchError(() => of([]))),
      ),
    )
      .pipe(takeUntilDestroyed())
      .subscribe(lists => {
        this.knownGames.update(known => [...known, ...lists.flat()]);
        untracked(() => this.leaveTakenDefault());
        this.activity.set(
          leagueActivity(gamesToActivity(lists.flat()), new Date()),
        );
      });
    // An older season (a link "Fill this week", a season picked in the calendar): its games
    // are loaded too, so its taken Saturdays are crossed out as well
    const around = new Set([year - 1, year, year + 1]);
    effect(() => {
      const season = this.game().season;
      if (!season || around.has(season)) return;
      around.add(season);
      this.gameApi
        .find({ season })
        .pipe(catchError(() => of([])))
        .subscribe(list =>
          this.knownGames.update(known => [...known, ...list]),
        );
    });
    // The floating note shows the text as it is now
    effect(() => {
      const note = this.noteOfGame();
      if (note) untracked(() => this.floating.refresh(note));
    });
    // A new game opens in the working season: this week in the season of today, else its
    // first Saturday. A day asked in the address (Missing games) makes its season the working one.
    let started = false;
    effect(() => {
      if (started || this.store.mode() !== EnumGameMode.Create) return;
      started = true;
      untracked(() => {
        const asked = this.askedDay();
        if (asked) this.working.select(seasonOf(asked));
        // The date starts as now: on a Saturday it is a game day, but without a season (S10.82)
        if (asked || !this.pickedDay() || !this.game().season)
          this.setDay(
            asked ?? defaultGameDay(new Date(), this.working.season()),
          );
        this.leaveTakenDefault();
      });
    });
    // Another working season chosen in the menu leaves the wizard for the games of that season
    // (owner 2026-12-22, S10.128): a game stays in its own season, a new one is not carried over
    // Only a change counts: the season the page opened with is not a choice of the menu
    let seenSeason: number | null = null;
    effect(() => {
      const season = this.working.season();
      untracked(() => {
        const before = seenSeason;
        seenSeason = season;
        if (before === null || before === season) return;
        const game = this.game();
        if (!game.season || game.season === season) return;
        if (this.store.mode() === EnumGameMode.Create && !started) return;
        this.notify.success(
          `Working season: ${seasonLabel(season)}. The game of ${seasonLabel(game.season)} is left`,
        );
        void this.router.navigate(['/admin/games']);
      });
    });
    // A saved game of another season (a link, the list) makes its season the working one
    effect(() => {
      const { id, season } = this.game();
      untracked(() => {
        if (!id || !season || season === this.working.season()) return;
        this.working.select(season);
        this.notify.success(`Working season: ${seasonLabel(season)}`);
      });
    });
    // The first change of a game somebody else sent to review is asked about (S10.158)
    effect(() => {
      const ask = this.waitsForConsent();
      const review = this.game().status === EnumGameStatus.Review;
      untracked(() => {
        // Sent to review once more, it is asked again
        if (!review) this.editAgreed.set(false);
        if (ask && !this.editQuestion) this.askEdit();
      });
    });
    inject(DestroyRef).onDestroy(() => {
      const question = this.editQuestion;
      this.editQuestion = null;
      question?.close();
    });
    // The page that leaves sends its changes before the lease is released (S10.142)
    this.lease.saveOnLeave = () =>
      !this.game().id || !this.mayAutosave()
        ? null
        : this.published()
          ? this.store.additionsRequest()
          : this.store.saveRequest();
    // `?step=3`: the game created by a move between the steps opens on that step (S10.126);
    // `?step=review`: a notification that waits for the vote (S10.159)
    effect(() => {
      if (this.stepAsked || !this.store.storeLoaded() || !this.game().id)
        return;
      this.stepAsked = true;
      const step = this.address()?.get('step');
      const asked = step === 'review' ? this.steps.length - 1 : Number(step);
      untracked(() => {
        if (Number.isInteger(asked) && this.open()[asked]) this.step.set(asked);
      });
    });
    // The lease of a saved game is taken when it is loaded and renewed by a pulse
    effect(() => {
      const id = this.store.gameId();
      // Who only checks takes no lease (S10.157): the game stays free for its editors
      if (id && this.canEdit) this.lease.start(id);
    });
    // A game somebody else is editing: asked once, back to the games or stay and look (S10.143)
    effect(() => {
      const state = this.lease.state();
      untracked(() => {
        if (state === 'busy') {
          if (!this.busyQuestion && !this.looking) this.askBusy();
          return;
        }
        this.busyQuestion?.close();
        this.busyQuestion = null;
        if (this.looking && state === 'held') {
          this.notify.success('The game is free: you can edit it');
        }
        this.looking = false;
      });
    });
    inject(DestroyRef).onDestroy(() => {
      const question = this.busyQuestion;
      this.busyQuestion = null;
      question?.close();
    });
    // A draft is saved by itself a few seconds after the last change (S10.54)
    toObservable(this.store.game)
      .pipe(debounceTime(AUTOSAVE_MS), takeUntilDestroyed())
      .subscribe(() => {
        if (this.mayAutosave()) this.send();
      });
  }

  /** A saved game is sent whole, a published one only by its additions (S10.226). */
  private send() {
    if (this.published()) this.store.saveAdditions();
    else this.store.updateGame();
  }

  /**
   * The server gives no lease of a published game: its confirmed part is revoked first (S10.97).
   * Not of a friendly one: it is changed like a draft and stays published (S10.227).
   */
  readonly published = computed(
    () => this.game().status === EnumGameStatus.Published && !this.friendly(),
  );

  private readonly additionsChanged = computed(
    () => Object.keys(this.store.additions()).length > 0,
  );
  /** A link saved long ago is not asked about again: only the additions changed now are sent. */
  private readonly additionsProblem = computed(() =>
    'kornatovskyLink' in this.store.additions() ? this.linkProblem() : null,
  );
  private readonly autosaveInput = computed(() =>
    this.published() && !this.additionsLocked()
      ? {
          mode: this.store.mode(),
          // There is no lease of a published game: the version guards its additions (S10.226)
          lease: 'held' as const,
          published: true,
          valid: !this.additionsProblem(),
          changed: this.additionsChanged(),
          saving: this.store.saving(),
        }
      : this.draftInput(),
  );
  private readonly draftInput = computed(() => ({
    mode: this.store.mode(),
    lease: this.lease.state(),
    published: this.published(),
    valid:
      this.store.errors().size === 0 &&
      !this.linkProblem() &&
      !!this.game().number &&
      !!this.game().season,
    // Seen with errors too: `valid` keeps such changes from being sent
    changed: this.store.hasChanges(),
    saving: this.store.saving(),
    orderWaits: this.store.orderWaits(),
  }));
  /** Nothing is saved while the first change of a game on review waits for an answer (S10.158). */
  private mayAutosave() {
    return !this.waitsForConsent() && canAutosave(this.autosaveInput());
  }
  readonly autosaveLabel = computed(() =>
    this.canEdit ? autosaveLabel(this.autosaveInput()) : '',
  );

  /** The first thing that keeps the game from being saved, and the step to fix it. */
  private readonly saveProblem = computed(() => {
    if (this.published()) {
      const problem = this.additionsProblem();
      return { problem, step: problem ? 0 : null };
    }
    const first = this.blockers()[0] ?? this.linkProblem() ?? null;
    const taken = this.takenGame();
    const problem =
      first ??
      (taken
        ? this.friendly()
          ? 'A friendly game is already saved on this day'
          : `Game ${taken.number} is already saved on this Saturday`
        : !this.game().number || !this.game().season
          ? this.friendly()
            ? 'Pick the day of the game'
            : 'Pick the Saturday of the game'
          : null);
    const marked = this.marks().findIndex(m => m === 'error');
    const step =
      problem !== null
        ? marked >= 0 && this.open()[marked]
          ? marked
          : 0
        : this.store.orderWaits()
          ? ORDER_STEP
          : null;
    return { problem, step };
  });

  /** The state of the saving on the toolbar (S10.144). */
  readonly saveStatus = computed(() => {
    const created = !!this.game().id;
    const { problem, step } = this.saveProblem();
    return saveStatusOf({
      created,
      busy: this.published() ? this.additionsLocked() : this.locked(),
      viewer: !this.canEdit,
      published: this.published(),
      saving: this.store.saving(),
      changed: this.published()
        ? this.additionsChanged()
        : this.store.hasChanges(),
      closed: this.lease.closed(),
      valid: created ? this.autosaveInput().valid : this.canSave(),
      failed: this.store.saveFailed(),
      problem,
      problemStep: step,
      orderWaits: !this.published() && this.store.orderWaits(),
    });
  });

  /** The press on the state of the saving: save now, or open the step with the problem. */
  runSaveStatus() {
    const { action } = this.saveStatus();
    if (action === 'save') this.saveOnMove(this.step());
    if (action === 'fix') {
      const { step } = this.saveProblem();
      if (step !== null) this.go(step);
    }
  }

  /** A leave the wizard asked for itself (a created game, Back to games). */
  private leaveFreely = false;

  /**
   * What would be lost on a leave (S10.144): nothing when the changes can still be sent, as the
   * page sends them on its way out (S10.142).
   */
  private readonly unsavedReason = computed(() => {
    const status = this.saveStatus();
    const { problem } = this.saveProblem();
    if (
      this.game().id &&
      !this.published() &&
      status.state !== 'readonly' &&
      this.store.orderWaits()
    )
      return 'The goal order is not complete, so it is not saved: place every goal and assist to keep it.';
    switch (status.state) {
      case 'failed':
        return 'The last save failed: the changes may be lost.';
      case 'invalid':
        return `The server would refuse the changes: ${problem ?? 'the game has a problem'}.`;
      case 'pending':
        return this.game().id ? null : 'The game is not created yet.';
      case 'new':
        return this.store.hasChanges()
          ? `The game is not created yet: ${problem ?? 'go on to the next step to create it'}.`
          : null;
      default:
        return null;
    }
  });

  /** The guard of the route: asks only when the changes cannot be saved (S10.144). */
  canLeave(): boolean | Observable<boolean> {
    const reason = this.leaveFreely ? null : this.unsavedReason();
    if (!reason) return true;
    const data: ConfirmDialogData = {
      title: 'Changes are not saved',
      text: `${reason} Leave without saving?`,
      confirmLabel: 'Leave without saving',
      cancelLabel: 'Stay',
    };
    return this.dialog
      .open(ConfirmDialogComponent, { data, role: 'alertdialog' })
      .afterClosed()
      .pipe(map(leave => leave === true));
  }

  /** Closing the tab or reloading: the page cannot send the changes then (S10.144). */
  onBeforeUnload(event: BeforeUnloadEvent) {
    const state = this.saveStatus().state;
    const unsent =
      ['pending', 'failed', 'invalid', 'saving'].includes(state) ||
      (state === 'new' && this.store.hasChanges());
    if (!unsent || this.leaveFreely) return;
    event.preventDefault();
  }

  readonly teamIds = computed<[string, string]>(() => [
    this.teams()[0]?.id ?? '',
    this.teams()[1]?.id ?? '',
  ]);

  rowsOf(teamId: string) {
    return this.rows().filter(r => r.teamId === teamId);
  }
  /** The captain first, then the players in the order they were picked (GLOSSARY: «Номер выбора»). */
  orderedRowsOf(teamId: string) {
    return draftOrder(this.rows(), teamId);
  }
  /** The rows of a team with their numbers of the pick: the first team picks 1, 3, 5…, the other 2, 4, 6… */
  picksOf(teamId: string) {
    const draft = this.teams()[1]?.id === teamId ? 2 : 1;
    return draftPicks(this.rows(), teamId, draft);
  }
  /** A pick moves within its team by the drag or the arrow keys (S10.139); the captain stays first. */
  movePick(teamId: string, from: number, to: number) {
    if (this.locked()) return;
    this.store.moveStatisticRow(teamId, from, to);
  }
  /** The colour of the team itself: it does not change with the order of the teams. */
  teamColor(teamId: string) {
    const at = this.teams().findIndex(t => t.id === teamId);
    return teamColorVar(this.teams()[at]?.color, at);
  }
  captainName(teamId: string) {
    const id = this.captainOf(teamId);
    return id ? `Captain ${this.nameOf(id)}` : '';
  }
  /** The rare players stay in the list when they were asked for. */
  resetFilters() {
    this.query.set('');
    this.pos.set([]);
    this.playerFilters.set(this.showRare() ? {} : ACTIVE_ONLY);
    this.sortBy.set('Name');
  }
  /** A pick clears the search; the position and the order stay, to pick the next one of the same line (S10.113). */
  pickTo(playerId: string, teamId: string) {
    this.addToTeam(playerId, teamId);
    this.query.set('');
  }

  rivalOf(teamId: string) {
    return this.teamIds().find(t => t !== teamId) ?? '';
  }
  /** The publication in a word, beside the Confirm button (S10.142). */
  /** The stage of the game, in the words of every view (S10.145). */
  readonly stage = computed(() => {
    const { id, status, playedAt } = this.game();
    const day = playedAt ? new Date(playedAt) : null;
    return gameStage({
      created: !!id,
      status: this.skipped() && !id ? EnumGameStatus.Skipped : status,
      day: day && !Number.isNaN(day.getTime()) ? day : null,
      today: new Date(),
    });
  });
  /** The confirmations of a game on review: `1 of 2`. */
  readonly stageDetail = computed(() =>
    this.stage() === 'review'
      ? `${this.game().confirmations?.length ?? 0} of 2`
      : '',
  );
  /** What the stage asks of the signed-in person: confirm it now, or finish filling it. */
  readonly stageMine = computed((): GameStageMine => {
    const stage = this.stage();
    if (stage !== 'draft' && stage !== 'review') return null;
    if (this.canVote() && this.confirmBlock() === null) return 'turn';
    return stage === 'draft' &&
      (this.marks().at(-1) !== 'ok' || this.requiredLeft().length)
      ? 'finish'
      : null;
  });
  /** The stage on the toolbar opens the review, where the publication is decided. */
  openReview() {
    this.go(this.steps.length - 1);
  }

  private readonly confirmOn = computed(() =>
    this.features.isOn('FF_ADMIN_PAGE_GAMES'),
  );
  /** Who may vote on games (ADR 0030); the others do not see the button. */
  readonly canVote = computed(
    () => this.confirmOn() && this.auth.can('games.confirm'),
  );

  /**
   * Why the Confirm button waits, null when the vote of the signed-in person goes now (S10.142):
   * the creator's vote sends the draft to review, the vote of another person publishes it.
   */
  readonly confirmBlock = computed((): string | null => {
    const g = this.game();
    const me = this.auth.user()?.id;
    if (!g.id) return 'Go to the next step: the game is saved first';
    if (g.status === EnumGameStatus.Published) return 'The game is published';
    if (this.skipped()) return 'A skipped week is not confirmed';
    if (!me) return 'Sign in to confirm';
    const refusal = confirmationRefusal(
      {
        kind: g.kind,
        status: g.status,
        createdBy: g.createdBy,
        editors: g.editors,
        confirmations: g.confirmations,
        returnedBy: g.returnedBy,
        todos: this.todos.items(),
      },
      me,
    );
    if (refusal === 'status') return 'Enter the statistics first';
    if (refusal === 'twice')
      return gameAuthor(g) === me
        ? 'You sent it to review: it waits for another person'
        : 'You confirmed it';
    const left = toCheckText(this.toCheck());
    if (refusal === 'todos')
      return `Still to check: ${left}. Closed by ${closersOf(this.todos.items(), me)}`;
    if (refusal === 'author-first')
      return 'Its creator confirms it first and sends it to review';
    if (this.lease.state() === 'busy') return 'Another admin is editing';
    const required = this.requiredLeft();
    if (required.length) {
      const names = required.slice(0, 2).map(c => c.text);
      const more = required.length - names.length;
      return `Still to check: ${left}: ${names.join(', ')}${more ? ` and ${more} more` : ''}`;
    }
    if (this.marks().at(-1) !== 'ok')
      return 'Finish the steps first: the review lists what is missing';
    if (!this.canSave()) return 'Fix the errors first';
    return null;
  });

  /** What the vote does, for the title of the button. */
  readonly confirmEffect = computed(() => {
    if (this.sendsBack())
      return 'Your vote for your change; the creator looks at it and publishes the game';
    if (this.friendly())
      return 'It goes on the site at once and changes no number of the league';
    const me = this.auth.user()?.id;
    return me &&
      statusAfterConfirmation(this.game(), me) === EnumGameStatus.Published
      ? 'Your confirmation publishes the game'
      : 'Your confirmation sends the game to review';
  });

  /**
   * The vote sends my change of somebody else's game back to its creator (S10.158): the change
   * has made a draft of it, or will do so when it is saved together with the vote.
   */
  readonly sendsBack = computed(() => {
    const me = this.auth.user()?.id;
    if (!me) return false;
    return (
      sendsBack(this.game(), me) ||
      (this.othersOnReview() && this.store.hasConfirmedChanges())
    );
  });
  /** The word on the button of the vote. */
  readonly confirmLabel = computed(() =>
    this.friendly()
      ? 'Publish'
      : this.sendsBack()
        ? 'Send back to the author'
        : 'Confirm',
  );

  readonly historyOn = computed(() => this.features.isOn('FF_ADMIN_HISTORY'));
  /** Somebody else created the game and it is on review: a change returns it to him (S13.6). */
  private readonly othersOnReview = computed(() => {
    const g = this.game();
    const author = gameAuthor(g);
    return (
      g.status === EnumGameStatus.Review &&
      author !== undefined &&
      author !== this.auth.user()?.id
    );
  });
  /** The person agreed that his change returns this game to its creator. */
  private readonly editAgreed = signal(false);
  private editQuestion: MatDialogRef<ConfirmDialogComponent> | null = null;
  private readonly waitsForConsent = computed(
    () =>
      this.historyOn() &&
      this.othersOnReview() &&
      // A story or a note takes no votes back (S10.226)
      this.store.hasConfirmedChanges() &&
      !this.editAgreed(),
  );
  /** Grows when the person would rather ask than change: the toolbar opens "To check". */
  readonly askInstead = signal(0);
  /** `?check=questions|edits`: the part of "To check" a notification leads to (S10.159). */
  readonly askedCheck = computed(() => {
    const asked = this.address()?.get('check');
    return asked === 'questions' || asked === 'edits' ? asked : null;
  });

  private askEdit() {
    const data: ConfirmDialogData = {
      title: 'The game goes back to its author',
      text: 'It is on review. A change takes the votes back, and the author has to confirm the game again. Not sure about something? Ask a question in "To check" instead: the game stays on review.',
      confirmLabel: 'Change the game',
      cancelLabel: 'Ask a question',
    };
    const question = this.dialog.open(ConfirmDialogComponent, {
      data,
      role: 'alertdialog',
    });
    this.editQuestion = question;
    question.afterClosed().subscribe((change?: boolean) => {
      // Closed by the page that left it is not an answer
      if (this.editQuestion !== question) return;
      this.editQuestion = null;
      if (change) {
        this.editAgreed.set(true);
        // The pause of the autosave went by under the question
        if (this.mayAutosave()) this.store.updateGame();
        return;
      }
      this.store.discardChanges();
      if (change === false) this.askInstead.update(n => n + 1);
    });
  }

  confirm() {
    if (this.confirmBlock()) return;
    this.store.confirmGame();
  }
  /** The team by its captain, "Team Ivan Gromov" (GLOSSARY: Команда); its colour until there is one. */
  teamName(id: string) {
    const captain = this.captainOf(id);
    const name = captain && this.nameOf(captain);
    if (name) return `Team ${name}`;
    const at = this.teams().findIndex(t => t.id === id);
    return at < 0 ? '' : teamColorLabel(this.teams()[at].color, at);
  }
  /** The name of a person: Ivan Petrov (S10.95). */
  nameOf(playerId: string) {
    const player = this.players().find(p => p.id === playerId);
    return player ? adminNameOf(player) : '';
  }
  /** Everybody by name, for the texts that name people. */
  readonly named = computed(() =>
    this.players().map(p => ({ id: p.id, name: adminNameOf(p) })),
  );
  /** The person of a row for its tooltip (S10.154): the list of the players has the person, the row may not. */
  person(
    row: Pick<TPlayerStatisticFinal, 'playerId'> &
      Partial<Pick<TPlayerStatisticFinal, 'playerData'>>,
  ) {
    return personParts(
      this.players().find(p => p.id === row.playerId) ?? row.playerData ?? {},
    );
  }
  /**
   * The numbers of every player in the period of the captains (S10.127): they stand beside
   * the names of the select, each behind the icon of its metric.
   */
  private readonly captainChips = computed(() => {
    const byId = new Map(this.stats.playersEntities().map(p => [p.id, p]));
    const rows = draftPool(
      this.players().map(p => ({
        ...p,
        metadata:
          (byId.get(p.id) as { metadata?: unknown } | undefined)?.metadata ??
          (p as { metadata?: unknown }).metadata,
      })),
      {
        activity: leagueActivity([], new Date()),
        system: this.captainSystem(),
        season:
          this.period() === 'Season'
            ? String(this.game().season || seasonOf(new Date()))
            : ALL_TIME,
        query: '',
      },
    );
    return new Map(rows.map(r => [r.id, draftStatChips(r)]));
  });
  /** "Recent" are the captains of the last six months (S10.84); a player of the other team is grey. */
  captainOptions(teamId: string) {
    const chips = this.captainChips();
    // A captain archived since stays in his old game (S8.32)
    const playing = new Set(this.rows().map(r => r.playerId));
    return playerOptions(offeredPlayers(this.players(), playing), {
      activity: this.activityHere(),
      recent: 'captains',
      stats: id => chips.get(id) ?? [],
      disabledReason: id =>
        this.takenByOther(id, teamId) ? 'In the other team' : null,
    });
  }
  captainOf(teamId: string) {
    return this.rows().find(r => r.teamId === teamId && r.isCaptain)?.playerId;
  }
  takenByOther(playerId: string, teamId: string) {
    return this.rows().some(
      r => r.playerId === playerId && r.teamId !== teamId,
    );
  }

  /** The games of the seasons around this year, as loaded for the activity. */
  private readonly knownGames = signal<
    readonly {
      id?: string;
      playedAt: Date | string;
      number: number;
      season: number;
      status: string;
      metadata?: Parameters<typeof tournamentGames>[0][number]['metadata'];
    }[]
  >([]);

  // ---- the captains tournament (S10.136): pairs suggested from the games of the season
  readonly tournamentOn = computed(
    () =>
      this.features.isOn('FF_PUBLIC_CAPTAINS_TOURNAMENT') && !this.friendly(),
  );
  /** Captains who did not come this Saturday: left out of the suggestions. */
  readonly absentCaptains = signal<ReadonlySet<string>>(new Set());
  /** Who plays the tournament of a season (S10.138) and its calendar, read once a season is picked. */
  private readonly entrants = signal<TournamentEntrants | null>(null);
  private readonly entrantsApi = inject(PlayersService);
  private readonly loadEntrants = effect(onCleanup => {
    const season = this.game().season;
    if (!this.tournamentOn() || !season) return;
    const sub = this.entrantsApi
      .tournamentEntrants(season)
      .pipe(catchError(() => of({ season, playerIds: [], calendar: [] })))
      .subscribe(e => this.entrants.set(e));
    onCleanup(() => sub.unsubscribe());
  });
  /** The games of the season before this one, and the pool: the captains of them and the recent ones. */
  private readonly tournament = computed(() => {
    const { season, number, id } = this.game();
    const seen = new Set<string>();
    const before = this.knownGames().filter(g => {
      if (g.season !== season || (id && g.id === id)) return false;
      if (number && g.number >= number) return false;
      const key = g.id ?? `${g.season}:${g.number}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const read = this.entrants();
    const entrants = read?.season === season ? read : null;
    return tournamentSetup({
      games: tournamentGames(before),
      entrants: entrants?.playerIds ?? [],
      recentCaptains: this.activity().recentCaptains,
      calendar: entrants?.calendar ?? [],
    });
  });
  /** The captains of the pool for the marks "did not come": who plays next in the calendar first. */
  readonly poolCaptains = computed(() =>
    this.tournament()
      .pool.map(id => ({
        id,
        name: this.nameOf(id),
        absent: this.absentCaptains().has(id),
      }))
      .filter(c => c.name),
  );
  readonly pairSuggestions = computed(() => {
    if (!this.tournamentOn()) return [];
    const { games, pool, calendar, regularGames } = this.tournament();
    return suggestCaptainPairs(games, pool, this.absentCaptains(), {
      calendar,
      regularGames,
    }).map(s => ({
      ...s,
      firstName: this.nameOf(s.first),
      secondName: this.nameOf(s.second),
      reason: pairReason(s),
    }));
  });
  toggleAbsent(playerId: string) {
    this.absentCaptains.update(set => {
      const next = new Set(set);
      if (!next.delete(playerId)) next.add(playerId);
      return next;
    });
  }
  /** A suggestion puts both captains: the first draft into the first team (GLOSSARY: Драфт). */
  pickPair(first: string, second: string) {
    const [a, b] = this.teams();
    if (!a || !b || this.locked()) return;
    const playsFor = (playerId: string, teamId: string) =>
      this.rows().some(
        r => r.playerId === playerId && r.teamId === teamId && !r.isCaptain,
      );
    if (playsFor(first, b.id) || playsFor(second, a.id)) {
      this.notify.fail('A captain of the pair plays in the other team');
      return;
    }
    // Captains swapped: the second team gives its captain away first
    if (this.captainOf(b.id) === first) this.setCaptain(b.id, '');
    if (this.captainOf(a.id) !== first) this.setCaptain(a.id, first);
    if (this.captainOf(b.id) !== second) this.setCaptain(b.id, second);
  }
  /** The Saturdays (UTC midnight) that have another saved game: a game day holds one game. */
  private readonly otherGames = computed(() => {
    const own = this.game().id;
    const out = new Map<number, { number: number; season: number }>();
    for (const g of this.knownGames()) {
      if (own && g.id === own) continue;
      const day = utcDay(g.playedAt);
      if (day !== null) out.set(day, { number: g.number, season: g.season });
    }
    return out;
  });
  /** The other friendly games of the season: a day holds one of them, beside a game of the league. */
  private readonly friendlyGames = signal<readonly IGameDTO[]>([]);
  private readonly loadFriendly = effect(onCleanup => {
    const season = this.game().season;
    if (!this.friendly() || !season) return;
    const sub = this.gameApi
      .find({ season, kind: 'friendly' })
      .pipe(catchError(() => of([])))
      .subscribe(games => this.friendlyGames.set(games));
    onCleanup(() => sub.unsubscribe());
  });
  private readonly otherFriendly = computed(() => {
    const own = this.game().id;
    return new Map(
      this.friendlyGames()
        .filter(g => g.id !== own)
        .flatMap(g => {
          const day = friendlyDay(g.number);
          return day
            ? [[Date.parse(day), { number: g.number, season: g.season }]]
            : [];
        }) as [number, { number: number; season: number }][],
    );
  });
  private readonly takenBy = computed(() =>
    this.friendly() ? this.otherFriendly() : this.otherGames(),
  );
  readonly takenDays = computed(() => [...this.takenBy().keys()]);
  setKind(kind: GameKind) {
    if (!this.kindOpen() || (kind === 'friendly') === this.friendly()) return;
    const day = this.pickedDay();
    // A friendly game keeps no goal order: a half placed one would wait forever
    if (kind === 'league') {
      // The league invites nobody (S10.229)
      const ids = new Set(this.invited().map(i => i.id));
      this.rows()
        .filter(r => ids.has(r.playerId))
        .forEach(r => this.store.removeStatisticPlayer(r.id));
      this.invitedHere.set([]);
    }
    this.store.updateGameFields(
      kind === 'friendly' ? { kind, events: [] } : { kind, invited: [] },
    );
    if (kind === 'friendly') {
      if (this.skipped()) this.setSkipped(false);
      this.setDay(
        day && !isGameDay(day)
          ? day
          : defaultFriendlyDay(new Date(), this.working.season()),
      );
      return;
    }
    this.setDay(
      day && isGameDay(day)
        ? day
        : defaultGameDay(new Date(), this.working.season()),
    );
    this.leaveTakenDefault();
  }
  /** The saved game on the chosen Saturday, if it is not this one. */
  readonly takenGame = computed(() => {
    const day = this.pickedDay();
    return day ? (this.takenBy().get(day.getTime()) ?? null) : null;
  });

  /** The picker works with UTC midnight; a game is stored at noon of its local day. */
  readonly pickedDay = computed(() => {
    const at = new Date(this.game().playedAt);
    if (Number.isNaN(at.getTime())) return null;
    const day = new Date(
      Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()),
    );
    return this.friendly() !== isGameDay(day) ? day : null;
  });
  readonly seasonName = seasonLabel;
  readonly dayText = computed(() => {
    return this.pickedDay() ? dayText(this.game().playedAt) : '—';
  });
  readonly weeks = computed(() =>
    this.game().season ? weeksInSeason(this.game().season) : 52,
  );

  /**
   * A new game opened on the default Saturday that already has a game moves to the next
   * free one of the same season; a full season, or a day asked in the address, stays,
   * and the alert of the date step says why.
   */
  private leaveTakenDefault() {
    if (this.store.mode() !== EnumGameMode.Create || this.game().id) return;
    if (this.askedDay() || this.friendly()) return;
    const picked = this.pickedDay();
    if (!picked) return;
    const season = seasonOf(picked);
    const taken = this.otherGames();
    let day = picked;
    while (taken.has(day.getTime())) {
      const next = new Date(day.getTime() + WEEK_MS);
      if (seasonOf(next) !== season) return;
      day = next;
    }
    if (day.getTime() !== picked.getTime()) this.setDay(day);
  }

  /** Date, season and number go together: the number and the season follow from the day (S10.82). */
  setDay(day: Date | null) {
    if (!day) return;
    this.store.updateGameFields({
      playedAt: new Date(
        day.getUTCFullYear(),
        day.getUTCMonth(),
        day.getUTCDate(),
        12,
      ),
      season: seasonOf(day),
      number: this.friendly() ? friendlyNumber(day) : gameWeek(day),
    });
  }
  setSkipped(skipped: boolean) {
    this.store.updateStatus(
      skipped ? EnumGameStatus.Skipped : EnumGameStatus.New,
    );
  }
  setText(
    key: 'kornatovskyLink' | 'kornatovskyNote' | 'description' | 'staffNote',
    value: string,
  ) {
    this.store.updateGameFields({ [key]: value });
  }
  /** A player put at the captain place takes the row of the team and the badge. */
  /** The former captain leaves the team with his badge, unless a goal of the order names him. */
  setCaptain(teamId: string, playerId: string) {
    const former = this.rows().find(r => r.teamId === teamId && r.isCaptain);
    if (former && former.playerId !== playerId) {
      const named = this.events().some(
        e =>
          e.authorId === former.playerId ||
          e.attackerId === former.playerId ||
          e.assistIds.includes(former.playerId),
      );
      if (named) this.store.toggleIsCaptain({ id: '', teamId } as never);
      else this.store.removeStatisticPlayer(former.id);
    }
    if (!playerId) return;
    const id = generatePlayerStatisticID({ teamId, playerId });
    if (!this.rows().some(r => r.id === id)) this.addToTeam(playerId, teamId);
    this.store.toggleIsCaptain({ id, teamId } as never);
  }
  /**
   * The teams change colours (owner 2026-12-19): yellow and red change places, the people, the
   * goals and the order of the draft stay. A team of an old game has no colour, it is coloured
   * by its place: the swap writes the colours down.
   */
  swapColours() {
    const [first, second] = this.teams();
    if (!first || !second || this.locked()) return;
    const colourOf = (t: typeof first, place: number) =>
      t.color ?? (place === 0 ? EnumTeamColor.Yellow : EnumTeamColor.Red);
    this.store.updateTeams([
      { ...first, color: colourOf(second, 1) },
      { ...second, color: colourOf(first, 0) },
    ] as never);
  }
  /**
   * The squads change teams, the colours stay where they are (owner 2026-12-19); every goal of
   * the order goes with its scorers. Swap captains and Swap squads both do it.
   */
  swapSquads() {
    if (!this.store.swapEnabled() || this.locked()) return;
    this.store.swapStatistics();
    const written = this.game().finalScore;
    if (written)
      this.store.updateGameFields({ finalScore: [...written].reverse() });
    const events = this.game().events;
    if (events?.length)
      this.store.setEvents(
        events.map(e => ({ ...e, teamId: this.rivalOf(e.teamId) })),
      );
  }
  /**
   * Dual (GLOSSARY): the player also plays for the other team, there from zero. From S26/27
   * it is the switch of team at half-time: the 1st half for this team, the 2nd for the other.
   */
  setDual(row: TPlayerStatisticFinal) {
    const halves = halvesOf(row);
    // The halves were always there: a transfer is the switch at half-time in every season
    const { first, second } = switchedHalves(halves);
    this.store.changeHalves(row, first, null);
    this.store.toggleDual({
      ...row,
      goalsByFoot: 0,
      goalsByHead: 0,
      goalsByPenalty: 0,
      goalsByOwn: 0,
      assists: 0,
      isMVP: false,
      isDual: true,
      halves: [...second],
      injuredInHalf: null,
    } as never);
  }
  /** A row leaves its team; the other row of a dual player stops being one and plays the whole game. */
  removeFromTeam(row: TPlayerStatisticFinal) {
    if (!row.isDual) return this.store.removeStatisticPlayer(row.id);
    this.store.toggleDual({ ...row, isDual: false } as never);
    const other = this.rows().find(
      r => r.playerId === row.playerId && r.id !== row.id,
    );
    if (other) {
      const start = halvesOf(other).find(h => h) ?? null;
      this.store.changeHalves(
        other,
        bothHalves(start?.position ?? null, start?.positionDetail ?? null),
        null,
      );
    }
  }
  /** The halves of a row: an old row has only its position. */
  halvesOfRow(row: TPlayerStatisticFinal) {
    return halvesOf(row);
  }
  /** A new position of one half (S10.107): a pick in the 1st sets the 2nd until it is changed. */
  changeHalf(
    row: TPlayerStatisticFinal,
    half: 1 | 2,
    position: EnumPlayerPosition,
    positionDetail: EnumPlayerPositionDetail | null,
  ) {
    const value: HalfPosition = { position, positionDetail };
    this.store.changeHalves(row, pickHalf(halvesOf(row), half, value));
  }
  /** The half-time divider (S10.104): how many goals of the order were before the break. */
  readonly halfTimeAfter = computed(() => this.game().halfTimeAfter ?? null);
  /** The score of each half, "1 : 0"; null until the divider is marked. */
  readonly halfScores = computed(() => {
    const after = this.halfTimeAfter();
    if (after === null) return null;
    const ids = this.teamIds();
    const halves = halfScores({
      teams: ids.map(id => ({ id })),
      statistics: [],
      events: this.events(),
      halfTimeAfter: after,
    });
    return halves?.map(h => ids.map(id => h.get(id) ?? 0).join(' : ')) ?? null;
  });
  /**
   * Every game has its half-time at once (owner 2026-12-21, 2026-12-29): in the middle of the goals
   * placed; the admin drags it where it was.
   */
  ensureHalfTime() {
    if (this.locked() || this.halfTimeAfter() !== null) return;
    this.store.updateGameFields({
      halfTimeAfter: defaultHalfTime(this.events().length),
    });
  }
  /** A row without a position where it needs one: from S26/27 in every half played; none before. */
  missesPosition(row: TPlayerStatisticFinal) {
    return this.hasPositions() && halvesOf(row).some(h => h && !h.position);
  }
  /** The injury of a row as the wizard offers it (S10.104). */
  injuryOfRow(row: TPlayerStatisticFinal): InjuryChoice {
    return injuryOf(row.injuredInHalf);
  }
  setInjury(row: TPlayerStatisticFinal, choice: InjuryChoice) {
    const next = setInjury(halvesOf(row), choice, !!row.isDual);
    this.store.changeHalves(row, next.halves, next.injuredInHalf);
  }
  /**
   * One position for each half (P-07, P-08): a transfer plays one half in each row, injured in
   * the 1st half leaves the 2nd. Straightens rows that break it, such as the transfers to which
   * the migration of the halves gave both halves.
   */
  fixHalves() {
    if (this.locked() || !this.byHalves()) return;
    for (const { id, halves } of halvesFixes(this.rows())) {
      const row = this.rows().find(r => r.id === id);
      if (row) this.store.changeHalves(row, halves);
    }
  }
  /** The row of a player who switched team at half-time: no injury menu in the row of the 2nd half. */
  isSecondHalfRow(row: TPlayerStatisticFinal) {
    const [h1, h2] = halvesOf(row);
    return row.isDual && !h1 && !!h2;
  }
  /** The name of the other team of a row: where its player would dual to. */
  otherTeamName(teamId: string) {
    return this.teamName(this.rivalOf(teamId));
  }

  /** Somebody else holds the lease: the steps can be looked through, not changed. */
  readonly locked = computed(
    () => !this.canEdit || this.lease.state() === 'busy',
  );

  /**
   * The photos and videos are kept apart from the game, so neither its publication (S15.21) nor
   * somebody else's editing closes them; who checks games adds them too (S10.226).
   */
  readonly mediaLocked = computed(() => !this.auth.can('media.manage'));
  /** The tags have their own route too: neither a lease nor a publication closes them. */
  readonly tagsLocked = computed(() => !this.auth.can('tags.manage'));
  /**
   * The story, the author, the fans, the review and the note (GLOSSARY: Дополнения матча, S10.226)
   * change in a published game without a revoke; a closed season keeps them as they are.
   */
  readonly additionsLocked = computed(() =>
    this.published() ? !this.canEdit || this.lease.closed() : this.locked(),
  );
  /** The steps of a published game that hold something to change: they glow (S10.226). */
  readonly changeable = computed((): ReadonlySet<AdditionStep> => {
    const steps = new Set<AdditionStep>();
    if (!this.published()) return steps;
    if (!this.additionsLocked()) steps.add('Game').add('Story');
    if (this.tagsOn && !this.tagsLocked()) steps.add('Story');
    if (this.mediaOn && !this.mediaLocked()) steps.add('Media');
    return steps;
  });
  readonly additionsText = computed(() =>
    this.additionsLocked()
      ? `Photos, videos and tags ${CHANGED_HERE}`
      : `Photos and videos, tags, the story, the fans, the round review and the note ${CHANGED_HERE}`,
  );
  /** The step may be called "Story and tags". */
  private indexOf(step: AdditionStep) {
    return this.steps.findIndex(name => name.startsWith(step));
  }
  isChangeable(index: number) {
    return [...this.changeable()].some(step => this.indexOf(step) === index);
  }
  goTo(step: AdditionStep) {
    this.go(this.indexOf(step));
  }

  /** Why the wizard is read only, as the page and the question say it. */
  readonly readOnlyReason = computed(() => {
    if (this.lease.closed())
      return `Season ${seasonLabel(this.game().season)} is closed: open it again to change the game`;
    const until = this.lease.until();
    return `${this.lease.owner() ?? 'Someone'} is editing this game${
      until ? ` until ${timeText(until)}` : ''
    }`;
  });

  private askBusy() {
    // A published game is not taken by anybody: it says what is open, and leads there (S10.226)
    const open = this.published() && !this.lease.closed();
    if (open && this.address()?.get('step')) {
      this.looking = true;
      return;
    }
    const add: AdditionStep = this.changeable().has('Media')
      ? 'Media'
      : 'Story';
    const data: ConfirmDialogData = open
      ? {
          title: 'Game is published',
          text: `${this.additionsText()} ${CONFIRMED_TEXT}`,
          confirmLabel: add === 'Media' ? 'Add photos' : 'Add a story',
          cancelLabel: 'Look through it',
        }
      : {
          title: this.lease.closed() ? 'Season is closed' : 'Game is locked',
          text: `${this.readOnlyReason()}. Go back to the games, or stay and look through it: nothing can be changed while it is ${this.lease.closed() ? 'closed' : 'locked'}.`,
          confirmLabel: 'Back to games',
          cancelLabel: 'Stay and look',
        };
    const question = this.dialog.open(ConfirmDialogComponent, {
      data,
      role: 'alertdialog',
      // What opened the wizard is gone, the fields are locked: the page itself (S11.15)
      restoreFocus: '#main main',
    });
    this.busyQuestion = question;
    question.afterClosed().subscribe((yes?: boolean) => {
      // Closed by the page (the game was freed, the page left) it is not a choice
      if (this.busyQuestion !== question) return;
      this.busyQuestion = null;
      this.looking = !yes || open;
      if (!yes) return;
      if (open) return this.goTo(add);
      this.leaveFreely = true;
      void this.router.navigate(['/admin/games']);
    });
  }
  /** What keeps the game from being saved (rules of the server and of the form). */
  readonly blockers = computed(() => [...this.store.errors().values()]);
  /** The blockers that no required item says yet: the captains and the squads have their own. */
  private readonly otherBlockers = computed(() =>
    [...this.store.errors()]
      .filter(([key]) => !/^(captain|teams|statistics):/.test(key))
      .map(([, text]) => text),
  );

  addToTeam(playerId: string, teamId: string) {
    const playerData = this.players().find(p => p.id === playerId);
    if (!playerData) return;
    const guest = this.invitedHere().find(i => i.id === playerId);
    const known = this.game().invited ?? [];
    if (guest && !known.some(i => i.id === playerId))
      this.store.updateGameFields({ invited: [...known, guest] });
    // The position the player prefers is the default, it can be changed on the statistics step
    const preferred = (playerData as { position?: string | null }).position;
    const preferredDetail = (playerData as { positionDetail?: string | null })
      .positionDetail;
    const position =
      preferred && POSITION_CODES.has(preferred)
        ? (preferred as EnumPlayerPosition)
        : null;
    const positionDetail =
      position &&
      isValidPosition(
        position,
        preferredDetail as EnumPlayerPositionDetail | undefined,
      )
        ? ((preferredDetail as EnumPlayerPositionDetail | undefined) ?? null)
        : null;
    this.store.addStatisticPlayer({
      ...DEFAULT_STATISTIC_VALUES,
      position,
      positionDetail,
      // Both halves start in the preferred position (S10.107)
      halves: [...bothHalves(position, positionDetail)],
      playerId,
      teamId,
      playerData,
    } as unknown as TPlayerStatisticFinal);
  }
  /** One more or one less of a number of a player, never below zero. */
  stepStat(row: TPlayerStatisticFinal, key: StatKey, by: 1 | -1) {
    this.setStat(row, key, String((row[key] ?? 0) + by));
  }
  setStat(
    row: TPlayerStatisticFinal,
    key:
      | 'goalsByFoot'
      | 'goalsByHead'
      | 'goalsByPenalty'
      | 'goalsByOwn'
      | 'assists',
    value: string,
  ) {
    const next = Math.max(0, Math.trunc(Number(value) || 0));
    this.store.patchNumberKeysStatistics({
      statistic: row as never,
      number: next - (row[key] ?? 0),
      key,
    });
  }
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** The local day of a stored game as UTC midnight, the way the picker counts days. */
function utcDay(at: Date | string): number | null {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}
