import { cpus } from 'node:os';

export interface CpuTime {
  busy: number;
  all: number;
}

/** The time of all the cores since the machine started: of the machine, a container sees it too. */
export function cpuTime(): CpuTime {
  let idle = 0;
  let all = 0;
  for (const { times } of cpus()) {
    idle += times.idle;
    all += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { busy: all - idle, all };
}

/** The busy share between two readings, 0..100; no time between them is no load. */
export function cpuUsed(from: CpuTime, to: CpuTime): number {
  const all = to.all - from.all;
  if (all <= 0) return 0;
  return Math.min(100, Math.max(0, ((to.busy - from.busy) / all) * 100));
}
