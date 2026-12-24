import { readFile } from 'node:fs/promises';

/** Bytes since the machine (the disk) or the container (the network) started. */
export interface IoBytes {
  netIn: number;
  netOut: number;
  diskRead: number;
  diskWrite: number;
}

/** The kernel counts sectors of 512 bytes whatever the disk has. */
const SECTOR = 512;
/** Whole disks: a partition and a device mapper would count the same bytes again. */
const DISK = /^(?:[svh]d[a-z]+|xvd[a-z]+|nvme\d+n\d+)$/;

export function parseIo(net: string, disks: string): IoBytes {
  const io = { netIn: 0, netOut: 0, diskRead: 0, diskWrite: 0 };
  for (const line of net.split('\n')) {
    const [, name, rest] = /^\s*([^:\s]+):\s*(.+)$/.exec(line) ?? [];
    if (!name || name === 'lo') continue;
    const fields = rest.split(/\s+/).map(Number);
    io.netIn += fields[0];
    io.netOut += fields[8];
  }
  for (const line of disks.split('\n')) {
    const fields = line.trim().split(/\s+/);
    if (!DISK.test(fields[2] ?? '')) continue;
    io.diskRead += Number(fields[5]) * SECTOR;
    io.diskWrite += Number(fields[9]) * SECTOR;
  }
  return io;
}

/** Only Linux has these files; elsewhere the counters stay at 0. */
export async function ioBytes(): Promise<IoBytes> {
  const read = (path: string) => readFile(path, 'utf8').catch(() => '');
  return parseIo(await read('/proc/net/dev'), await read('/proc/diskstats'));
}

/** Bytes a second between two readings; a counter that went back is no traffic. */
export function ioRate(from: IoBytes, to: IoBytes, seconds: number): IoBytes {
  const rate = (key: keyof IoBytes) =>
    seconds > 0 ? Math.max(0, Math.round((to[key] - from[key]) / seconds)) : 0;
  return {
    netIn: rate('netIn'),
    netOut: rate('netOut'),
    diskRead: rate('diskRead'),
    diskWrite: rate('diskWrite'),
  };
}
