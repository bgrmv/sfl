import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { daysBefore, leagueDay } from '@sfl/domain';
import type {
  VisitInput,
  VisitRange,
  VisitSection,
  VisitsReport,
} from '@sfl/schemas';
import { Model } from 'mongoose';

import { User } from '../users/users.schema';
import { Visit } from './visit.schema';

const RANGE_DAYS: Record<VisitRange, number> = {
  week: 7,
  month: 30,
  quarter: 90,
  // Whole weeks: the page draws a bar for each
  year: 52 * 7,
};

/** Search engines and previews of chats run the page too; those that say so are not people. */
const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse/i;

/** Counts sections and time, never people (S9.4, ADR 0046). */
@Injectable()
export class VisitsService {
  constructor(
    @InjectModel(Visit.name) private readonly visits: Model<Visit>,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {}

  /** `browser` is only looked at, not kept. */
  async count(
    { section, opened, seconds }: VisitInput,
    browser = '',
  ): Promise<void> {
    if (ROBOT.test(browser)) return;
    await this.visits
      .updateOne(
        { day: leagueDay(new Date()), section },
        { $inc: { opens: opened ? 1 : 0, seconds } },
        { upsert: true },
      )
      .exec();
  }

  async report(range: VisitRange): Promise<VisitsReport> {
    const today = leagueDay(new Date());
    const length = RANGE_DAYS[range];
    const first = daysBefore(today, length - 1);
    const [rows, week, month] = await Promise.all([
      this.visits
        .find({ day: { $gte: first } })
        .lean()
        .exec(),
      this.activeSince(daysBefore(today, RANGE_DAYS.week - 1)),
      this.activeSince(daysBefore(today, RANGE_DAYS.month - 1)),
    ]);

    const sections = new Map<
      VisitSection,
      { opens: number; seconds: number }
    >();
    const opensOf = new Map<number, number>();
    for (const { day, section, opens, seconds } of rows) {
      const sum = sections.get(section) ?? { opens: 0, seconds: 0 };
      sections.set(section, {
        opens: sum.opens + opens,
        seconds: sum.seconds + seconds,
      });
      opensOf.set(day.getTime(), (opensOf.get(day.getTime()) ?? 0) + opens);
    }

    return {
      sections: [...sections]
        .map(([section, sum]) => ({ section, ...sum }))
        .sort((a, b) => b.opens - a.opens || b.seconds - a.seconds),
      days: Array.from({ length }, (_, i) => {
        const day = daysBefore(today, length - 1 - i);
        return {
          day: day.toISOString().slice(0, 10),
          opens: opensOf.get(day.getTime()) ?? 0,
        };
      }),
      people: { week, month },
    };
  }

  private activeSince(day: Date): Promise<number> {
    return this.users.countDocuments({ lastVisitOn: { $gte: day } }).exec();
  }
}
