import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

/** The outside check waits for seconds; the driver alone would look for a server for 30. */
const PING_TIMEOUT_MS = 2000;

/** Whether the site can work: the server is up and the database answers (S9.2). */
@Injectable()
export class HealthService {
  private readonly logger = new Logger('Health');
  private down = false;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  /** The reason of a failure goes to the log only: the route is public. */
  async check(): Promise<void> {
    try {
      await this.ping();
    } catch (error) {
      // Once per outage: the check repeats for as long as it lasts
      if (!this.down) {
        this.logger.warn(
          `The database does not answer: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      this.down = true;
      throw new ServiceUnavailableException('Service unavailable');
    }
    if (this.down) this.logger.log('The database answers again');
    this.down = false;
  }

  private async ping(): Promise<void> {
    const { db } = this.connection;
    if (!db) throw new Error('no connection');

    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`no answer in ${PING_TIMEOUT_MS} ms`)),
        PING_TIMEOUT_MS,
      );
    });
    try {
      // timeoutMS: the driver drops the command too, the pings do not pile up
      await Promise.race([
        db.command({ ping: 1 }, { timeoutMS: PING_TIMEOUT_MS }),
        timeout,
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
}
