import { DateTextPipe } from './date-text.pipe';

describe('sflDate (S10.175)', () => {
  const pipe = new DateTextPipe();
  const at = new Date(2026, 11, 5, 9, 7);

  it('writes the day, the weekday and the time', () => {
    expect(pipe.transform(at)).toBe('5 December 2026');
    expect(pipe.transform(at, 'weekday')).toBe('Saturday, 5 December 2026');
    expect(pipe.transform(at, 'time')).toBe('5 December 2026, 09:07');
  });

  it('takes the UTC day when asked, and nothing for no date', () => {
    expect(pipe.transform('2026-12-05T23:30:00Z', 'day', 'UTC')).toBe(
      '5 December 2026',
    );
    expect(pipe.transform(null, 'day', 'UTC')).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });
});
