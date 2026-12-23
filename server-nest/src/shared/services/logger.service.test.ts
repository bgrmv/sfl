import * as fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { FileLoggerService } from './logger.service';

// Parallel test workers start apps at once: another one may create logs/ between the check and mkdir
vi.mock('node:fs', async importOriginal => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return { ...actual, existsSync: () => false };
});

describe('FileLoggerService', () => {
  it('starts when the log folder appears after the check', () => {
    fs.mkdirSync('logs', { recursive: true });

    expect(() => new FileLoggerService().onModuleInit()).not.toThrow();
  });
});
