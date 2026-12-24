import { describe, expect, it } from 'vitest';
import { forecastExample } from './forecast-example';

describe('the example of the forecast on «How points work» (S10.147)', () => {
  it('each player has his strength, each team its expected points and percents', () => {
    const ex = forecastExample('Ancient');
    expect(ex.teams).toHaveLength(2);
    for (const t of ex.teams) {
      expect(t.players.length).toBeGreaterThan(0);
      for (const p of t.players) expect(p.strength).toBeGreaterThan(0);
    }
    expect(ex.expected[0] + ex.expected[1]).toBe(100);
    expect(ex.real[0] + ex.real[1]).toBe(100);
  });

  it('the stronger squad is expected to make more, the game decides the reality', () => {
    const ex = forecastExample('Ancient');
    expect(ex.expected[0]).toBeGreaterThan(50);
    // The weaker team made more points in the example: the reality is on its side
    expect(ex.real[1]).toBeGreaterThan(50);
  });

  it('the scale of the system is said', () => {
    expect(forecastExample('Ancient').scale).toBe(8);
    expect(forecastExample('Positional').scale).toBe(30);
  });
});
