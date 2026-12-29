import { spawn } from 'node:child_process';

/** A program that hangs would block every next dump. */
const TIMEOUT = 30 * 60_000;
/** The reason of a failure is in the last lines. */
const STDERR_TAIL = 2_000;

/** A child process without the secrets of the app in its environment. */
export function runProgram(
  program: string,
  args: string[],
  clean: (text: string) => string = text => text,
): Promise<void> {
  return new Promise((done, reject) => {
    const child = spawn(program, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: TIMEOUT,
      env: { PATH: process.env.PATH, GOMEMLIMIT: '96MiB' },
    });
    let stderr = '';
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-STDERR_TAIL);
    });
    child.on('error', (error: NodeJS.ErrnoException) =>
      reject(
        error.code === 'ENOENT'
          ? new Error(`${program} is not installed`)
          : error,
      ),
    );
    child.on('close', (code, signal) => {
      if (code === 0) return done();
      const end = signal ? `stopped by ${signal}` : `exited with code ${code}`;
      reject(new Error(`${program} ${end}: ${clean(stderr).trim()}`));
    });
  });
}
