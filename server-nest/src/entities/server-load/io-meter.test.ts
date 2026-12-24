import { describe, expect, it } from 'vitest';
import { ioRate, parseIo } from './io-meter';

const NET = `Inter-|   Receive                 |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo: 999 1 0 0 0 0 0 0 999 1 0 0 0 0 0 0
  eth0: 100 1 0 0 0 0 0 0 20 1 0 0 0 0 0 0
  eth1:   5 1 0 0 0 0 0 0 1 1 0 0 0 0 0 0
`;
const DISKS = ` 253 0 vda 10 0 4 0 10 0 8 0 0 0 0
 253 1 vda1 10 0 4 0 10 0 8 0 0 0 0
   7 0 loop0 10 0 4 0 10 0 8 0 0 0 0
`;

describe('parseIo', () => {
  it('sums the networks without the loopback and whole disks without partitions', () => {
    expect(parseIo(NET, DISKS)).toEqual({
      netIn: 105,
      netOut: 21,
      diskRead: 4 * 512,
      diskWrite: 8 * 512,
    });
  });
  it('knows nothing without the files of Linux', () => {
    expect(parseIo('', '').netIn).toBe(0);
  });
});

describe('ioRate', () => {
  const at = (n: number) => ({
    netIn: n,
    netOut: n,
    diskRead: n,
    diskWrite: n,
  });
  it('is bytes a second', () => {
    expect(ioRate(at(0), at(600), 60)).toEqual(at(10));
  });
  it('is 0 after a counter went back and without time', () => {
    expect(ioRate(at(600), at(0), 60)).toEqual(at(0));
    expect(ioRate(at(0), at(600), 0)).toEqual(at(0));
  });
});
