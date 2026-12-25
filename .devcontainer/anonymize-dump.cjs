// Makes a de-identified copy of a dump made by db-dump.cjs (S11.2).
//
//   node .devcontainer/anonymize-dump.cjs <inDir> [outDir]
//
// outDir defaults to <inDir>-anonymized. The output keeps ids, links between
// documents, scores and statistics, so the golden-master tests (S2.2) give the
// same numbers as on the real data; it replaces everything that identifies a
// person: names, emails, Google links, avatars, ages, nicknames and the free text
// of games; old password hashes are dropped (S8.19). The script prints counts, never values.
//
// SFL_SITE_ADMIN_EMAIL=<email> keeps that one account whole (email, name, Google link, roles) and
// the player linked to it, so the owner signs in to a copy of production as himself:
// with Google, or with "Dev sign-in" by his id (ADR 0023, ADR 0026). Everybody else is
// de-identified and has no email: nobody signs in as them but by "Dev sign-in". The
// address is never printed.
//
// The result is for local use (seed, tests). It is not committed until the
// owner has looked at it: the whole of _dumps/ is in .gitignore.
const {
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} = require('node:fs');
const { join, resolve } = require('node:path');
const { EJSON } = require('./db.cjs');

const [inArg, outArg] = process.argv.slice(2);
if (!inArg) {
  console.error(
    'Usage: node .devcontainer/anonymize-dump.cjs <inDir> [outDir]',
  );
  process.exit(1);
}
const inDir = resolve(inArg);
const outDir = resolve(outArg || `${inDir}-anonymized`);

const files = readdirSync(inDir).filter(f => /^[^.]+\..+\.json$/.test(f));
const collections = {};
for (const file of files) {
  const name = file.slice(file.indexOf('.') + 1, -'.json'.length);
  collections[name] = {
    prefix: file.slice(0, file.indexOf('.')),
    docs: EJSON.parse(readFileSync(join(inDir, file), 'utf8'), {
      relaxed: false,
    }),
  };
}
for (const required of ['users', 'players', 'games', 'roles']) {
  if (!collections[required])
    throw new Error(`Collection "${required}" is missing in ${inDir}`);
}

// Everything that identifies a person: collected from the input, searched for in the output
// value -> the field it came from: a leak names the field, never the value
const secrets = new Map();
// Words that stay in the output on purpose (dev admin, role names)
const ALLOWED = new Set(['admin', 'user']);
const remember = (value, source) => {
  if (typeof value !== 'string') return;
  const text = value.trim().toLowerCase();
  if (text.length >= 4 && !ALLOWED.has(text) && !secrets.has(text))
    secrets.set(text, source);
};
// The place of a to-do is the name of a step of the wizard (WIZARD_STEPS in
// client/src/pages/admin/model/wizard.state.ts), maybe with a detail after it.
// The bare name is not personal and is a common word ("game"): it stays.
const WIZARD_STEPS = new Set([
  'game',
  'captains',
  'draft',
  'statistics',
  'goal order',
  'review',
]);
const isStepName = value =>
  typeof value === 'string' && WIZARD_STEPS.has(value.trim().toLowerCase());

const keepEmail = (process.env.SFL_SITE_ADMIN_EMAIL || '').trim().toLowerCase();
const keptUser = keepEmail
  ? collections.users.docs.find(
      u => typeof u.email === 'string' && u.email.toLowerCase() === keepEmail,
    )
  : undefined;
if (keepEmail && !keptUser) {
  throw new Error(
    'SFL_SITE_ADMIN_EMAIL is set, but no such user is in the dump',
  );
}
const keptId = keptUser ? String(keptUser._id) : undefined;

const adminRoleIds = new Set(
  collections.roles.docs
    .filter(r => r.name === 'ADMIN')
    .map(r => String(r._id)),
);

// Personal and dead on purpose: not reported as unknown fields
const DROPPED_KNOWN = [
  'email',
  'identities',
  'googleSub',
  'password',
  'passwordAlgorithm',
  'tokenVersion',
  'avatar',
  'age',
  'birthDate',
  'country',
  '__v',
  'createdAt',
  'updatedAt',
];

let userNo = 0;
const users = collections.users.docs.map(user => {
  userNo += 1;
  // The kept account stays whole, but for a dead password hash: nothing of it
  // is a secret to search for in the output
  if (keptUser && String(user._id) === keptId) {
    const { password, passwordAlgorithm, ...kept } = user;
    return { result: kept, dropped: [] };
  }
  for (const key of [
    'email',
    'name',
    'surname',
    'nickname',
    'avatar',
    'password',
    'googleSub',
  ])
    remember(user[key], `users.${key}`);
  // What Google said about the person (S8.19): every value is personal
  for (const identity of user.identities ?? [])
    for (const key of [
      'sub',
      'email',
      'name',
      'givenName',
      'familyName',
      'picture',
    ])
      remember(identity[key], `users.identities.${key}`);
  if (typeof user.email === 'string')
    remember(user.email.split('@')[0], 'users.email');

  const isAdmin = (user.roles ?? []).some(id => adminRoleIds.has(String(id)));
  const result = {
    _id: user._id,
    name: isAdmin ? `Admin${userNo}` : `Name${userNo}`,
    surname: `Surname${userNo}`,
    roles: user.roles ?? [],
  };
  // Fields this script does not know are dropped, not copied: a new field
  // with personal data cannot slip through. Their names are reported below.
  return {
    result,
    dropped: Object.keys(user).filter(
      k => !(k in result) && !DROPPED_KNOWN.includes(k),
    ),
  };
});

const droppedUserFields = new Set(users.flatMap(u => u.dropped));
// The name of an account copied into a game (confirmations, lock) becomes the
// name the account got here, so the copy stays consistent
const nameOfAccount = new Map(
  users.map(u => [String(u.result._id), u.result.name]),
);

// Free text of a player (the note of the staff, S10.106, and any field this script does not
// know) may name people: every top-level string but the enums and ids is blanked
const PLAYER_STRINGS_KEPT = new Set([
  '_id',
  'id',
  'user',
  'status',
  'position',
  'positionDetail',
]);
const blankedPlayerFields = new Set();
let playerNo = 0;
const players = collections.players.docs.map(player => {
  playerNo += 1;
  if (keptId && String(player.user) === keptId) return player;
  remember(player.nickname, 'players.nickname');
  // Only an old dump has it: the nickname is of the person (S10.95)
  const copy = {
    ...player,
    ...(player.nickname ? { nickname: `Player${playerNo}` } : {}),
  };
  for (const [key, value] of Object.entries(player)) {
    if (
      key === 'nickname' ||
      typeof value !== 'string' ||
      PLAYER_STRINGS_KEPT.has(key)
    )
      continue;
    remember(value, `players.${key}`);
    copy[key] = '';
    if (value) blankedPlayerFields.add(key);
  }
  return copy;
});

// Free text of a game (link, description, the old `note`, ...) may name people:
// every top-level string except the ones listed here is blanked. `createdBy` is
// the id of a user (S10.89, set-game-author), `storyAuthorId` too (S10.132): kept
// as ids are everywhere else
const GAME_STRINGS_KEPT = new Set([
  'status',
  'id',
  'createdBy',
  'storyAuthorId',
  'returnedBy',
]);
// A link to a round review (S10.98) is public and names the round and the score,
// not people: it is kept when it leads to the league's news over https
const REVIEW_LINK_FIELDS = new Set(['link', 'kornatovskyLink']);
const isReviewLink = value => {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && url.hostname === 'sport.kornatovsky.lv';
  } catch {
    return false;
  }
};
const blankedGameFields = new Set();
const games = collections.games.docs.map(game => {
  const copy = { ...game };
  for (const [key, value] of Object.entries(game)) {
    if (
      REVIEW_LINK_FIELDS.has(key) &&
      typeof value === 'string' &&
      isReviewLink(value)
    ) {
      copy[key] = value.trim();
      continue;
    }
    if (typeof value === 'string' && !GAME_STRINGS_KEPT.has(key)) {
      remember(value, `games.${key}`);
      copy[key] = '';
      blankedGameFields.add(key);
    }
  }
  // The to-do list (S10.99): questions about people and their names; the ids stay
  if (Array.isArray(game.todos)) {
    copy.todos = game.todos.map(todo => {
      const item = { ...todo };
      for (const key of [
        'text',
        'place',
        'createdByName',
        'doneByName',
        'doneReason',
      ]) {
        if (key === 'place' && isStepName(todo.place)) continue;
        if (typeof todo[key] === 'string') {
          remember(todo[key], `games.todos.${key}`);
          item[key] = '';
        }
      }
      // The replies under it (S10.157)
      if (Array.isArray(todo.replies)) {
        item.replies = todo.replies.map(reply => {
          const line = { ...reply };
          for (const key of ['text', 'createdByName']) {
            if (typeof reply[key] === 'string') {
              remember(reply[key], `games.todos.replies.${key}`);
              line[key] = '';
            }
          }
          return line;
        });
      }
      return item;
    });
    if (game.todos.length) blankedGameFields.add('todos');
  }
  // The versions (S10.158) hold ids and numbers; the fingerprints of the texts are dropped, a
  // short text could be guessed by its fingerprint
  if (Array.isArray(game.history)) {
    copy.history = game.history.map(v => ({
      ...v,
      content: { ...v.content, marks: {} },
    }));
  }
  // Who confirmed the draft (S10.35) and who holds the lease (S10.54): the
  // account id stays, the copied name follows the account
  const accountName = (holder, source) => {
    remember(holder.name, source);
    return nameOfAccount.get(String(holder.accountId)) ?? '';
  };
  if (Array.isArray(game.confirmations)) {
    copy.confirmations = game.confirmations.map(c =>
      typeof c.name === 'string'
        ? { ...c, name: accountName(c, 'games.confirmations.name') }
        : c,
    );
  }
  if (game.lock && typeof game.lock.name === 'string') {
    copy.lock = {
      ...game.lock,
      name: accountName(game.lock, 'games.lock.name'),
    };
  }
  // Why a confirmation was revoked: free text
  if (game.revoked && typeof game.revoked.reason === 'string') {
    remember(game.revoked.reason, 'games.revoked.reason');
    copy.revoked = { ...game.revoked, reason: '' };
    blankedGameFields.add('revoked.reason');
  }
  for (const note of game.notes ?? []) remember(note, 'games.notes');
  if ('notes' in game) {
    copy.notes = ['', ''];
    blankedGameFields.add('notes');
  }
  return copy;
});

// The notifications (S10.159) hold ids, a kind and times. Only the known fields are copied, so a
// text added to them later cannot slip through
const NOTIFICATION_KEPT = [
  '_id',
  'accountId',
  'gameId',
  'kind',
  'by',
  'count',
  'at',
  'readAt',
  'sitting',
];
if (collections.notifications) {
  collections.notifications.docs = collections.notifications.docs.map(doc =>
    Object.fromEntries(
      NOTIFICATION_KEPT.filter(key => key in doc).map(key => [key, doc[key]]),
    ),
  );
}

// The flags the owner moved are of prod (S8.29): dev keeps its own
delete collections.features;

// The closing of a season (S10.140) holds ids and numbers, but its reasons are free text
if (collections.seasonclosings) {
  const noReason = row => (row.reason ? { ...row, reason: '' } : row);
  collections.seasonclosings.docs = collections.seasonclosings.docs.map(
    doc => ({
      ...doc,
      ...(doc.records ? { records: doc.records.map(noReason) } : {}),
      ...(doc.log ? { log: doc.log.map(noReason) } : {}),
    }),
  );
}

const output = {
  users: users.map(u => u.result),
  players,
  games,
  roles: collections.roles.docs,
  ...Object.fromEntries(
    Object.entries(collections)
      .filter(
        ([name]) => !['users', 'players', 'games', 'roles'].includes(name),
      )
      .map(([name, { docs }]) => [name, docs]),
  ),
};

mkdirSync(outDir, { recursive: true });
const written = {};
for (const [name, docs] of Object.entries(output)) {
  const text = EJSON.stringify(docs, null, 2, { relaxed: true }) + '\n';
  writeFileSync(join(outDir, `${collections[name].prefix}.${name}.json`), text);
  written[name] = { docs: docs.length, text: text.toLowerCase() };
}

// The kept account and its player stay whole on purpose, and another account
// may share a value with them (the same name): that is not a leak
for (const doc of [
  keptUser,
  ...collections.players.docs.filter(p => keptId && String(p.user) === keptId),
]) {
  for (const value of Object.values(doc ?? {}))
    if (typeof value === 'string') secrets.delete(value.trim().toLowerCase());
}

// Where in the output a value is: field paths with [] for arrays, never values
const pathsOf = (value, secret, path, found) => {
  if (typeof value === 'string') {
    if (value.toLowerCase().includes(secret)) found.add(path || '(value)');
  } else if (Array.isArray(value)) {
    for (const item of value) pathsOf(item, secret, `${path}[]`, found);
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      const at = path ? `${path}.${key}` : key;
      if (key.toLowerCase().includes(secret)) found.add(`${at} (field name)`);
      pathsOf(item, secret, at, found);
    }
  }
  return found;
};

// Leak check: not one collected value may be left in the output
let leaks = 0;
for (const [secret, source] of secrets) {
  for (const [name, { text }] of Object.entries(written)) {
    if (text.includes(secret)) {
      leaks += 1;
      const plain = EJSON.serialize(output[name], { relaxed: true });
      const where = [...pathsOf(plain, secret, '', new Set())].join(', ');
      console.error(
        `LEAK: a value of length ${secret.length} from ${source} is still in "${name}"${where ? ` at ${where}` : ''}`,
      );
    }
  }
}

for (const [name, { docs }] of Object.entries(written))
  console.log(`${name}: ${docs}`);
if (blankedGameFields.size)
  console.log(`game fields blanked: ${[...blankedGameFields].join(', ')}`);
if (blankedPlayerFields.size)
  console.log(`player fields blanked: ${[...blankedPlayerFields].join(', ')}`);
if (droppedUserFields.size)
  console.log(`user fields dropped: ${[...droppedUserFields].join(', ')}`);
console.log(`checked ${secrets.size} personal values, leaks: ${leaks}`);
console.log(`Written to ${outDir}`);
if (leaks) process.exit(2);
