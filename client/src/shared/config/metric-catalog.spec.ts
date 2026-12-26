import { describe, expect, it } from 'vitest';
import {
  METRICS,
  metricInfo,
  metricRule,
  type MetricKey,
} from './metric-catalog';

describe('the catalog of the metrics (S10.109)', () => {
  const entries = Object.entries(METRICS) as [
    MetricKey,
    (typeof METRICS)[MetricKey],
  ][];

  it('every metric has a short name, a name, an icon, a description and an example', () => {
    for (const [key, m] of entries) {
      expect(m.key, key).toBe(key);
      for (const field of [
        'short',
        'name',
        'icon',
        'description',
        'example',
      ] as const) {
        expect(metricInfo(key)[field], `${key}.${field}`).not.toBe('');
      }
    }
  });

  it('the metrics the systems count apart tell the rule of each system', () => {
    for (const key of ['points', 'plusMinus', 'balance', 'outcome'] as const) {
      expect(metricRule(key, 'Ancient'), key).toMatch(/^Ancient/);
      expect(metricRule(key, 'Positional'), key).toMatch(/^Positional/);
    }
    expect(metricRule('goals', 'Positional')).toBeNull();
  });

  it('LR is called Balance: the outcome as a number (owner 2026-12-21)', () => {
    expect(metricInfo('balance').short).toBe('Balance');
    expect(metricInfo('balance').description).toContain('outcome as a number');
    expect(metricInfo('balance').description).toContain('Formerly LR');
    expect(METRICS.balance.ru?.short).toBe('Баланс');
    expect(metricInfo('plusMinus').description).toContain(
      'how big the outcome was',
    );
  });

  it('the injury is an outcome of the positional system only, from S26/27', () => {
    expect(METRICS.injury).toMatchObject({
      systems: 'Positional',
      since: 2027,
    });
  });

  it('goals by foot are counted always; penalties and own goals only from S26/27 (owner 2026-12-22)', () => {
    expect(METRICS.footGoals.systems).toBe('both');
    expect(METRICS.headers.systems).toBe('both');
    for (const key of ['penalties', 'ownGoals'] as const)
      expect(METRICS[key], key).toMatchObject({
        systems: 'Positional',
        since: 2027,
      });
  });
});
