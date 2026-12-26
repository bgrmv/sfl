import { computed, signal, type Signal } from '@angular/core';
import { language, type Language } from './language';

type Translated = Exclude<Language, 'en'>;
type Loaders<T> = Record<Translated, () => Promise<T>>;

export interface Texts<T> extends Signal<T> {
  /** Brings the texts of a language; a second call does not load them again. */
  load(language: Language): Promise<void>;
}

const areas = new Set<Texts<unknown>>();

/** The language on its way, until its texts are here; then `language()` says it. */
let coming: Language | null = null;

/**
 * The texts of one part of the site: English lies next to the code, the other languages are files
 * of their own and load when somebody reads in them. The type of the English object is the
 * contract: a key that a translation misses or invents does not compile.
 *
 * `const t = SHELL_TEXTS;` in a component, `{{ t().menu.more }}` in its template.
 */
export function defineTexts<T extends object>(
  en: T,
  loaders: Loaders<T>,
): Texts<T> {
  const loaded = signal<Partial<Record<Translated, T>>>({});
  const running = new Map<Translated, Promise<void>>();

  const load = (next: Language): Promise<void> => {
    if (next === 'en') return Promise.resolve();
    const known = running.get(next);
    if (known) return known;
    const loading = loaders[next]().then(
      texts => loaded.update(all => ({ ...all, [next]: texts })),
      (error: unknown) => {
        // The next attempt asks the server again
        running.delete(next);
        throw error;
      },
    );
    running.set(next, loading);
    return loading;
  };

  const current = computed((): T => {
    const now = language();
    return now === 'en' ? en : (loaded()[now] ?? en);
  });
  const texts: Texts<T> = Object.assign(current, { load });
  areas.add(texts);
  // A part that comes with its page, after the language was chosen; English until it is here
  for (const next of new Set([language(), coming ?? 'en']))
    load(next).catch(() => undefined);
  return texts;
}

/** The texts of a language for every part of the site that is on the page. */
export async function loadTexts(next: Language): Promise<void> {
  coming = next;
  try {
    let known = 0;
    // The first page may arrive meanwhile with texts of its own
    while (known < areas.size) {
      known = areas.size;
      await Promise.all([...areas].map(area => area.load(next)));
    }
  } finally {
    if (coming === next) coming = null;
  }
}
