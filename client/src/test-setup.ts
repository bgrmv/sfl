import { beforeEach } from 'vitest';

// A choice kept in localStorage (the working season, the rating system) must not leak from one
// test into the next.
beforeEach(() => localStorage.clear());
