import { EXAMPLES } from '@sfl/domain/halves-examples';
import { describe, expect, it } from 'vitest';
import { scoringExamples } from './scoring-examples';
import type { ScoringSystem } from './scoring-table';

const all = (system: ScoringSystem) =>
  scoringExamples(system).flatMap(c => c.examples);
const byId = (system: ScoringSystem, id: string) =>
  all(system).find(e => e.id === id)!;

describe('scoring examples (docs/specs/halves.md, S10.70)', () => {
  it('every example has the numbers of the spec, in both systems', () => {
    for (const system of ['Ancient', 'Positional'] as const) {
      const key = system === 'Ancient' ? 'ancient' : 'positional';
      const shown = all(system).filter(e => e.id.startsWith('H-'));
      expect(shown.length).toBeGreaterThan(0);
      for (const e of shown) {
        expect([e.points, e.plusMinus, e.winLoss], `${system} ${e.id}`).toEqual(
          EXAMPLES[e.id][key],
        );
        expect(e.lines.reduce((sum, l) => sum + l.value, 0)).toBe(e.points);
      }
    }
  });

  it('an injured player is counted by the score of the half he finished (S10.115)', () => {
    expect(byId('Positional', 'H-08').lines).toEqual([
      { label: 'Действия · ничего', value: 0 },
      { label: '1-й тайм · защитник · тайм 1:0 · победа', value: 1.5 },
    ]);
  });

  it('an own goal costs a point in the new system only', () => {
    expect(byId('Positional', 'H-12').lines[0]).toEqual({
      label:
        'Действия · пенальти +1, передача перед голом головой +2, автогол −1',
      value: 2,
    });
    expect(byId('Ancient', 'H-12').lines).toEqual([
      {
        label: 'Действия · пенальти +1, передача перед голом головой +2',
        value: 3,
      },
    ]);
  });

  it('writes the score of the game, with the halves where they matter', () => {
    expect(byId('Positional', 'H-01').meta).toBe('3:1 (таймы 2:0, 1:1)');
    expect(byId('Ancient', 'H-01').meta).toBe('3:1');
    expect(byId('Ancient', 'H-10').meta).toBe('Red 2:1 Blue (таймы 2:0, 0:1)');
    expect(byId('Ancient', 'H-12').meta).toBe('4:3');
    expect(byId('Ancient', 'H-15').meta).toBe('2:2');
  });

  it('who did not come gets nothing', () => {
    for (const system of ['Ancient', 'Positional'] as const) {
      const absent = byId(system, 'absent');
      expect([absent.points, absent.plusMinus, absent.winLoss]).toEqual([
        0, 0, 0,
      ]);
    }
  });
});
