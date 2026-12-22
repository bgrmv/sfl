// Run by `pnpm check` (step pull-prod) with `node --test`.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { firstCause } from './child-errors.mjs';

const pipe = () => Object.assign(new Error('write EPIPE'), { code: 'EPIPE' });
const ok = { status: 'fulfilled' };
const no = reason => ({ status: 'rejected', reason });

describe('firstCause', () => {
  it('is null when every step went well', () => {
    assert.equal(firstCause([ok, ok]), null);
  });

  it('names the program that stopped, not the broken pipe it left', () => {
    const cause = firstCause([
      no(pipe()),
      ok,
      no(new Error('age exited with code 1')),
    ]);
    assert.equal(cause.message, 'age exited with code 1');
  });

  it('keeps the broken pipe when nothing else failed', () => {
    assert.equal(firstCause([no(pipe()), ok]).code, 'EPIPE');
  });
});
