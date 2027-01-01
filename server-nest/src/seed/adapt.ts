import { INestApplicationContext } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, Error as MongooseError, Model } from 'mongoose';
import {
  MigrationsService,
  RecalculateGamesReport,
} from '../entities/migrations/migrations.service';

export interface AdaptReport {
  recalculate: RecalculateGamesReport;
  /** Rows that held the old forward code `FRWD` and now hold `FWD` (S10.88). */
  positionsMigrated: { players: number; games: number };
  /**
   * S8.19: password hashes and made-up emails gone, `googleSub` moved to
   * `identities`, as on prod after the rollout. Skipped (false) when no admin
   * has an email or Google: a copy without SFL_SITE_ADMIN_EMAIL; DevAdminSeeder helps there.
   */
  signInMigrated: boolean;
  /** A second dry run changes nothing: the metadata is stable. */
  stableAfterRecalculation: boolean;
  /** Model name -> field path -> number of documents that break the current schema. */
  invalid: Record<string, Record<string, number>>;
}

/**
 * Brings a copy of production to the model of the current code without renaming a
 * collection or a field (ADR 0023): the migrations of the code are applied, the
 * metadata of the games and the totals of the players are calculated by the current
 * rules (`@sfl/domain`), and every document is checked against the current schemas.
 * The report holds counts and field paths only, never a value (a value may be personal).
 * Idempotent. Deletes nothing: the caller checks that the database is local.
 */
export async function adaptToCurrentModel(
  app: INestApplicationContext,
): Promise<AdaptReport> {
  const connection = app.get<Connection>(getConnectionToken(), {
    strict: false,
  });
  const migrations = app.get(MigrationsService, { strict: false });

  // Before the recalculation: the rules of the games know only the new codes
  const positions = await migrations.migratePositions({ apply: true });
  await migrations.positionsSeaDune({ apply: true });
  // After the codes: the halves take the position of the row as it is now
  await migrations.splitPositionsByHalf({ apply: true });

  await migrations.renameFootballTerms({ apply: true });

  await migrations.setGameAuthor({ apply: true });

  await migrations.moveRoundReview({ apply: true });

  await migrations.teamColors({ apply: true });

  await migrations.dropPlayerCaptainFlag({ apply: true });

  await migrations.gameReviewStatus({ apply: true });

  await migrations.copyNicknameToUser({ apply: true });

  await migrations.showBirthdays({ apply: true });

  // The same order as the rollout on prod (runbook migrations.md)
  const signIn = await migrations.dropPasswordsAndEmails({ apply: false });
  if (signIn.adminsWithAccess) {
    await migrations.dropPasswordsAndEmails({ apply: true });
  }

  const recalculate = await migrations.recalculateGames({ apply: true });
  // After the recalculation: the forecasts grow by the metadata of the games (S10.236)
  await migrations.recalculateForecasts({ apply: true });
  const check = await migrations.recalculateGames({ apply: false });

  const invalid: AdaptReport['invalid'] = {};
  for (const [name, model] of Object.entries(connection.models)) {
    const paths = await invalidPaths(model);
    if (Object.keys(paths).length) invalid[name] = paths;
  }

  return {
    positionsMigrated: {
      players: positions.playersChanged,
      games: positions.gamesChanged,
    },
    recalculate,
    signInMigrated: Boolean(signIn.adminsWithAccess),
    stableAfterRecalculation: !check.gamesChanged && !check.playersChanged,
    invalid,
  };
}

async function invalidPaths(
  model: Model<any>,
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for await (const doc of model.find().lean().cursor()) {
    const error = await new model(doc).validate().then(
      () => null,
      (e: unknown) => {
        if (e instanceof MongooseError.ValidationError) return e;
        throw e;
      },
    );
    for (const path of Object.keys(error?.errors ?? {})) {
      counts[path] = (counts[path] ?? 0) + 1;
    }
  }
  return counts;
}
