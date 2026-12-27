import type { MetPair } from './tournament-view';
import { CAPTAINS_NEXT_TEXTS } from '../i18n';

/** A captain as the ranking of the page knows them: only the games they led. */
export interface LedRecord {
  id: string;
  no: number | null;
  games: number;
  w: number;
  d: number;
  l: number;
  form: string;
  formInjured: readonly number[];
}

interface PairLike {
  firstId: string;
  secondId: string;
  first: string;
  second: string;
  reason: string;
}

export interface DuelSide {
  id: string;
  name: string;
  draft: string;
  number: number | null;
  /** `2–0–1`, won–drawn–lost as captain; empty when they led no game. */
  record: string;
  form: string;
  formInjured: readonly number[];
}

export interface NextDuel {
  sides: [DuelSide, DuelSide];
  /** `1–0–2` from the side of the first draft, this season; empty: they have not met. */
  meetings: string;
  reason: string;
  /** Who plays when one of the two does not come. */
  spare: Pick<PairLike, 'firstId' | 'secondId' | 'first' | 'second'>[];
}

const turned = (text: string) => text.split('–').reverse().join('–');

/**
 * The pair of the next Saturday large, the other suggestions in one line (S10.190). The record
 * against each other is told from the side of the first draft.
 */
export function nextDuel(
  pairs: readonly PairLike[],
  met: readonly MetPair[],
  records: readonly LedRecord[],
  numberOf: (id: string) => number | null,
): NextDuel | null {
  const [pair, ...others] = pairs;
  if (!pair) return null;
  const t = CAPTAINS_NEXT_TEXTS();
  const side = (id: string, name: string, draft: string): DuelSide => {
    const r = records.find(x => x.id === id);
    return {
      id,
      name,
      draft,
      number: numberOf(id),
      record: r?.games ? `${r.w}–${r.d}–${r.l}` : '',
      form: r?.form ?? '',
      formInjured: r?.formInjured ?? [],
    };
  };
  const straight = met.find(
    m => m.aId === pair.firstId && m.bId === pair.secondId,
  );
  const back = met.find(m => m.aId === pair.secondId && m.bId === pair.firstId);
  const text = straight?.text ?? (back && turned(back.text));
  return {
    sides: [
      side(pair.firstId, pair.first, t.draft1),
      side(pair.secondId, pair.second, t.draft2),
    ],
    meetings: text ?? '',
    reason: pair.reason,
    spare: others.map(({ firstId, secondId, first, second }) => ({
      firstId,
      secondId,
      first,
      second,
    })),
  };
}
