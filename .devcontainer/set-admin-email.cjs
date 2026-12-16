// Sets the Google address of an administrator on a database that is already
// seeded (S8.19, ADR 0026): there are no passwords, the administrator signs in
// with Google under this address. Nothing is dropped.
//
//   DATABASE_URL=... DATABASE_DB=prod SFL_ALLOW_REMOTE_DB=1 \
//   SEED_ADMIN_EMAIL=you@gmail.com \
//   node .devcontainer/set-admin-email.cjs
//
// The administrator is the only ADMIN of the database, or the one whose email is
// OLD_ADMIN_EMAIL. His old Google link is forgotten and his sessions end: the next
// sign-in with Google under the new address links the account.
//
// DATABASE_URL and DATABASE_DB are required: no default, so that a forgotten variable
// cannot send the change to the local database or to the wrong one.
const { connect, run } = require('./db.cjs');

const EMAIL = /^\S+@\S+\.\S+$/;

// Returns the number of sessions that were closed
async function setAdminEmail(db, { from, to }) {
  const email = String(to ?? '').trim().toLowerCase();
  if (!EMAIL.test(email)) throw new Error('a valid email is required');

  const users = db.collection('users');
  const role = await db.collection('roles').findOne({ name: 'ADMIN' });
  if (!role) throw new Error('no ADMIN role, nothing is changed');

  let admin;
  if (from) {
    admin = await users.findOne({ email: from.trim().toLowerCase(), roles: role._id });
    if (!admin) throw new Error('that administrator is not found, nothing is changed');
  } else {
    const admins = await users.find({ roles: role._id }).limit(2).toArray();
    if (admins.length !== 1) {
      throw new Error(
        `${admins.length} administrators: name one with OLD_ADMIN_EMAIL, nothing is changed`,
      );
    }
    admin = admins[0];
  }
  if (await users.findOne({ email, _id: { $ne: admin._id } })) {
    throw new Error('another user has this email, nothing is changed');
  }

  await users.updateOne(
    { _id: admin._id },
    {
      $set: { email },
      // The Google link goes, in its form of S8.19 (identities) and before it (googleSub)
      $pull: { identities: { provider: 'google' } },
      $unset: { googleSub: '', password: '', passwordAlgorithm: '' },
      $inc: { tokenVersion: 1 }, // refresh tokens issued before are void
    },
  );
  const { deletedCount } = await db
    .collection('sessions')
    .deleteMany({ userId: String(admin._id) });
  return deletedCount;
}

module.exports = { setAdminEmail };

if (require.main === module) {
  run(async () => {
    const { DATABASE_URL, DATABASE_DB } = process.env;
    if (!DATABASE_URL || !DATABASE_DB) {
      throw new Error('set DATABASE_URL and DATABASE_DB explicitly');
    }
    const { db, dbName } = await connect({ access: 'remote-write' });
    const closed = await setAdminEmail(db, {
      from: process.env.OLD_ADMIN_EMAIL,
      to: process.env.SEED_ADMIN_EMAIL,
    });
    // The address is not printed: the log of a terminal is not a place for it
    console.log(
      `Database "${dbName}": the administrator signs in with Google under the new address, sessions closed: ${closed}`,
    );
  });
}
