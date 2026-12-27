import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

// .devcontainer/anonymize-dump.cjs with SFL_SITE_ADMIN_EMAIL: the owner's own account stays usable in dev (ADR 0023)

const SCRIPT = resolve(__dirname, '../../../.devcontainer/anonymize-dump.cjs');
const ADMIN_ROLE = '00000000-0000-4000-8000-0000000000a1';
const OWNER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'sfl-anon-'));
  dirs.push(dir);
  const write = (name: string, docs: unknown[]) =>
    writeFileSync(join(dir, `prod.${name}.json`), JSON.stringify(docs));
  write('roles', [{ _id: ADMIN_ROLE, name: 'ADMIN' }]);
  write('users', [
    {
      _id: OTHER,
      email: 'other.person@mail.example',
      name: 'Otherfirst',
      surname: 'Otherlast',
      password: 'hash-of-other',
      identities: [
        {
          provider: 'google',
          sub: 'google-sub-of-other',
          email: 'other.google@mail.example',
          name: 'Othergoogle Person',
        },
      ],
      roles: [],
    },
    {
      _id: OWNER,
      email: 'owner.real@mail.example',
      name: 'Ownerfirst',
      surname: 'Ownerlast',
      password: 'argon-hash-of-owner',
      passwordAlgorithm: 'argon2id',
      googleSub: 'google-sub-of-owner',
      tokenVersion: 3,
      roles: [ADMIN_ROLE],
    },
  ]);
  write('players', [
    { _id: 'p1', user: OWNER, nickname: 'OwnerNick' },
    { _id: 'p2', user: OTHER, nickname: 'OtherNick' },
  ]);
  write('games', [
    {
      _id: 'g1',
      status: 'published',
      link: 'https://example.test/ownerfirst-video',
      kornatovskyNote: 'OwnerNick scored twice',
      staffNote: 'Ask OwnerNick about the 3rd goal',
      // The author is a user id, as in audits and sessions: an id, not free text
      createdBy: OWNER,
    },
    {
      _id: 'g2',
      status: 'published',
      link: 'https://sport.kornatovsky.lv/48-tur-bmw-honda-41-1-1-3-0/',
      kornatovskyLink: 'https://sport.kornatovsky.lv/49-tur-honda-bmw-2-1/',
      kornatovskyNote: 'OtherNick scored',
      todos: [
        {
          id: 't1',
          text: 'Did OtherNick pass for #2?',
          place: 'Draft · OtherNick',
          playerId: OTHER,
          createdBy: OTHER,
          createdByName: 'Othername',
          doneBy: OWNER,
          doneByName: 'Ownername',
          doneReason: 'OtherNick told me',
          replies: [
            {
              id: 'r1',
              text: 'OtherNick did',
              createdBy: OWNER,
              createdByName: 'Ownername',
            },
          ],
        },
      ],
    },
  ]);
  write('features', [{ _id: 'FF_PUBLIC_PAGE_TAGS', audience: 'NOBODY' }]);
  write('audits', [{ _id: 'a1', userId: OWNER, route: '/games' }]);
  return dir;
}

function run(dir: string, env: Record<string, string>) {
  const out = `${dir}-out`;
  dirs.push(out);
  const log = execFileSync('node', [SCRIPT, dir, out], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
  const read = (name: string) =>
    JSON.parse(readFileSync(join(out, `prod.${name}.json`), 'utf8'));
  return {
    users: read('users'),
    players: read('players'),
    games: read('games'),
    log,
  };
}

describe('anonymize-dump.cjs SFL_SITE_ADMIN_EMAIL', () => {
  it('keeps the chosen account whole and de-identifies the others', () => {
    const { users, players } = run(fixture(), {
      SFL_SITE_ADMIN_EMAIL: 'Owner.Real@mail.example',
    });
    const owner = users.find((u: any) => u._id === OWNER);
    expect(owner).toMatchObject({
      email: 'owner.real@mail.example',
      name: 'Ownerfirst',
      googleSub: 'google-sub-of-owner',
      roles: [ADMIN_ROLE],
    });
    // The hash of a password is dead since S8.19: it does not stay even for the owner
    expect(owner).not.toHaveProperty('password');
    expect(owner).not.toHaveProperty('passwordAlgorithm');
    const other = users.find((u: any) => u._id === OTHER);
    expect(JSON.stringify(other)).not.toMatch(
      /other\.person|Otherfirst|hash-of-other/,
    );
    expect(other).not.toHaveProperty('email');
    expect(other).not.toHaveProperty('password');
    expect(other).not.toHaveProperty('identities');
    expect(JSON.stringify(users)).not.toMatch(
      /google-sub-of-other|Othergoogle/,
    );
    expect(players.find((p: any) => p._id === 'p1').nickname).toBe('OwnerNick');
    expect(players.find((p: any) => p._id === 'p2').nickname).not.toBe(
      'OtherNick',
    );
  });

  it('leaves out the flags the owner moved on prod: dev keeps its own (S8.29)', () => {
    const dir = fixture();
    run(dir, {});

    expect(existsSync(join(`${dir}-out`, 'prod.audits.json'))).toBe(true);
    expect(existsSync(join(`${dir}-out`, 'prod.features.json'))).toBe(false);
  });

  it('is not a leak when another account shares a value with the kept one', () => {
    const dir = fixture();
    const users = JSON.parse(
      readFileSync(join(dir, 'prod.users.json'), 'utf8'),
    );
    users[0].surname = 'Ownerlast';
    writeFileSync(join(dir, 'prod.users.json'), JSON.stringify(users));
    const result = run(dir, {
      SFL_SITE_ADMIN_EMAIL: 'owner.real@mail.example',
    });
    expect(result.users.find((u: any) => u._id === OTHER).surname).not.toBe(
      'Ownerlast',
    );
    expect(result.users.find((u: any) => u._id === OWNER).surname).toBe(
      'Ownerlast',
    );
  });

  it('keeps nobody without the variable and never prints the address', () => {
    const { users, log } = run(fixture(), {});
    expect(JSON.stringify(users)).not.toMatch(
      /owner\.real|argon-hash|google-sub/,
    );
    expect(log).not.toMatch(/owner\.real/);
  });

  it('fails when the chosen account is not in the dump, without the address in the message', () => {
    let message = '';
    try {
      run(fixture(), { SFL_SITE_ADMIN_EMAIL: 'nobody@mail.example' });
    } catch (error) {
      message = String((error as { stderr?: string }).stderr);
    }
    expect(message).toMatch(/SFL_SITE_ADMIN_EMAIL/);
    expect(message).not.toMatch(/nobody@mail/);
  });

  it('blanks the free text of a player (the note, S10.106) and keeps his enums; no leak', () => {
    const dir = fixture();
    const players = JSON.parse(
      readFileSync(join(dir, 'prod.players.json'), 'utf8'),
    );
    players[1] = {
      ...players[1],
      status: 'active',
      position: 'DEF',
      positionDetail: 'DS',
      note: 'Otherfirst plays only on Saturdays',
      // A field the script does not know yet is free text too
      nicknameOld: 'Otherfirst Otherlast',
    };
    writeFileSync(join(dir, 'prod.players.json'), JSON.stringify(players));
    const { players: out, log } = run(dir, {
      SFL_SITE_ADMIN_EMAIL: 'owner.real@mail.example',
    });
    expect(out[1]).toMatchObject({
      status: 'active',
      position: 'DEF',
      positionDetail: 'DS',
      note: '',
      nicknameOld: '',
    });
    expect(log).toContain('player fields blanked: note, nicknameOld');
    expect(log).toContain('leaks: 0');
  });

  it('keeps a link to a round review on sport.kornatovsky.lv, blanks any other link (S10.98)', () => {
    const { games, log } = run(fixture(), {});
    expect(games[0].link).toBe('');
    expect(games[1].link).toBe(
      'https://sport.kornatovsky.lv/48-tur-bmw-honda-41-1-1-3-0/',
    );
    expect(games[1].kornatovskyLink).toBe(
      'https://sport.kornatovsky.lv/49-tur-honda-bmw-2-1/',
    );
    expect(games[1].kornatovskyNote).toBe('');
    expect(log).toContain('leaks: 0');
  });

  it('keeps the author of a game (a user id) and blanks the free text; no false leak', () => {
    const { games, log } = run(fixture(), {
      SFL_SITE_ADMIN_EMAIL: 'owner.real@mail.example',
    });
    expect(games[0].createdBy).toBe(OWNER);
    expect(games[0].link).toBe('');
    expect(games[0].kornatovskyNote).toBe('');
    // The note of the staff (S10.103) is free text too
    expect(games[0].staffNote).toBe('');
    expect(log).toContain('leaks: 0');
  });

  it('blanks the to-do list of a game: the words and the names, the ids stay (S10.99)', () => {
    const { games, log } = run(fixture(), {});
    expect(games[1].todos).toEqual([
      {
        id: 't1',
        text: '',
        place: '',
        playerId: OTHER,
        createdBy: OTHER,
        createdByName: '',
        doneBy: OWNER,
        doneByName: '',
        doneReason: '',
        replies: [{ id: 'r1', text: '', createdBy: OWNER, createdByName: '' }],
      },
    ]);
    expect(log).toContain('leaks: 0');
  });

  it('keeps the versions of a game, without the fingerprints of the texts (S10.158)', () => {
    const dir = fixture();
    const file = join(dir, 'prod.games.json');
    const games = JSON.parse(readFileSync(file, 'utf8'));
    games[1].returnedBy = OTHER;
    games[1].history = [
      { n: 1, by: OTHER, content: { number: 3, marks: { staffNote: 'ab12' } } },
    ];
    games[1].historyVotes = [{ accountId: OWNER, n: 1 }];
    writeFileSync(file, JSON.stringify(games));
    const { games: out, log } = run(dir, {});
    expect(out[1].returnedBy).toBe(OTHER);
    expect(out[1].history).toEqual([
      { n: 1, by: OTHER, content: { number: 3, marks: {} } },
    ]);
    expect(out[1].historyVotes).toEqual([{ accountId: OWNER, n: 1 }]);
    expect(log).toContain('leaks: 0');
  });

  it('keeps the ids and times of the notifications and drops a field it does not know (S10.159)', () => {
    const dir = fixture();
    const line = {
      _id: 'n1',
      accountId: OTHER,
      gameId: 'g2',
      kind: 'question',
      by: OWNER,
      count: 2,
      at: '2026-12-25',
      readAt: null,
    };
    writeFileSync(
      join(dir, 'prod.notifications.json'),
      JSON.stringify([{ ...line, text: 'OtherNick did it' }]),
    );
    const { log } = run(dir, {});
    const out = readFileSync(
      join(`${dir}-out`, 'prod.notifications.json'),
      'utf8',
    );
    expect(JSON.parse(out)).toEqual([line]);
    expect(log).toContain('leaks: 0');
  });

  it('keeps the closing of a season without its reasons: they are free text (S10.140)', () => {
    const dir = fixture();
    const record = { key: 'forecast', skipped: true, by: OTHER };
    const line = { action: 'reopened', by: OWNER, at: '2026-12-25' };
    writeFileSync(
      join(dir, 'prod.seasonclosings.json'),
      JSON.stringify([
        {
          _id: 2026,
          records: [{ ...record, reason: 'OtherNick said so' }],
          log: [{ ...line, reason: 'OtherNick was wrong' }],
        },
      ]),
    );
    const { log } = run(dir, {});
    const out = readFileSync(
      join(`${dir}-out`, 'prod.seasonclosings.json'),
      'utf8',
    );
    expect(JSON.parse(out)).toEqual([
      {
        _id: 2026,
        records: [{ ...record, reason: '' }],
        log: [{ ...line, reason: '' }],
      },
    ]);
    expect(log).toContain('leaks: 0');
  });

  it('keeps a bare step of the wizard as the place of a to-do: a common word, not a false leak', () => {
    const dir = fixture();
    const games = JSON.parse(
      readFileSync(join(dir, 'prod.games.json'), 'utf8'),
    );
    games[1].todos.push(
      { id: 't2', text: 'Check the date', place: 'Game' },
      { id: 't3', text: 'Ask OtherNick', place: 'Review' },
    );
    writeFileSync(join(dir, 'prod.games.json'), JSON.stringify(games));
    // "game" is in the names of the routes of the audits too
    const { games: out, log } = run(dir, {});
    expect(out[1].todos[1]).toMatchObject({ text: '', place: 'Game' });
    expect(out[1].todos[2]).toMatchObject({ text: '', place: 'Review' });
    expect(log).toContain('leaks: 0');
  });

  it('gives the confirmations and the lock of a game the names the accounts got, blanks a revoke reason', () => {
    const dir = fixture();
    const games = JSON.parse(
      readFileSync(join(dir, 'prod.games.json'), 'utf8'),
    );
    games[1].confirmations = [
      { accountId: OTHER, name: 'Otherfirst Otherlast', at: '2026-12-01' },
      { accountId: OWNER, name: 'Ownerfirst', at: '2026-12-01' },
    ];
    games[1].lock = { accountId: OTHER, name: 'Otherfirst', expiresAt: 1 };
    games[1].revoked = { reason: 'Otherfirst asked', accountId: OWNER };
    writeFileSync(join(dir, 'prod.games.json'), JSON.stringify(games));
    const {
      users,
      games: out,
      log,
    } = run(dir, {
      SFL_SITE_ADMIN_EMAIL: 'owner.real@mail.example',
    });
    const other = users.find((u: any) => u._id === OTHER);
    expect(out[1].confirmations).toMatchObject([
      { accountId: OTHER, name: other.name },
      { accountId: OWNER, name: 'Ownerfirst' },
    ]);
    expect(out[1].lock).toMatchObject({ accountId: OTHER, name: other.name });
    expect(out[1].revoked).toMatchObject({ reason: '', accountId: OWNER });
    expect(JSON.stringify(out)).not.toMatch(/Otherfirst/);
    expect(log).toContain('leaks: 0');
  });

  it('names the field of a leak, never its value', () => {
    const dir = fixture();
    const games = JSON.parse(
      readFileSync(join(dir, 'prod.games.json'), 'utf8'),
    );
    games[0].staffNote = 'games';
    writeFileSync(join(dir, 'prod.games.json'), JSON.stringify(games));
    let stderr = '';
    try {
      run(dir, {});
    } catch (error) {
      stderr = String((error as { stderr?: string }).stderr);
    }
    expect(stderr).toMatch(
      /from games\.staffNote is still in "audits" at \[\]\.route/,
    );
    expect(stderr).not.toMatch(/\/games/);
  });
});
