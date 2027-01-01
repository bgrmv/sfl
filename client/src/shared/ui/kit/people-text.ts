import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { PersonNameComponent } from './person-name';

/** A person named in a sentence; `id` is the id of the player. */
export interface NamedPerson {
  readonly id: string | null | undefined;
  readonly name: string;
}

/**
 * A ready sentence with people in it ("Goals: Ivan P. ×2, Oleg K."): the same text, and each name
 * is a `sfl-person-name` (S10.95). The dictionary makes the whole sentence, because the order of
 * its words differs between the languages.
 */
@Component({
  selector: 'sfl-people-text',
  imports: [PersonNameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (p of parts(); track $index) {
      @if (p.id) {
        <sfl-person-name
          [of]="p.id"
          [text]="p.text"
        >
          <span [textContent]="p.text"></span>
        </sfl-person-name>
      } @else {
        <span [textContent]="p.text"></span>
      }
    }
  `,
})
export class PeopleTextComponent {
  readonly text = input.required<string>();
  readonly people = input.required<readonly NamedPerson[]>();

  protected readonly parts = computed(() => {
    const text = this.text();
    const people = this.people().filter(p => p.name);
    const parts: { id: string | null; text: string }[] = [];
    let from = 0;
    while (from < text.length) {
      // The first name from here; of two at one place the longer: "Ivan P." and "Ivan P. #7"
      const [next] = people
        .map(p => ({ ...p, at: text.indexOf(p.name, from) }))
        .filter(p => p.at >= 0)
        .sort((a, b) => a.at - b.at || b.name.length - a.name.length);
      if (!next) break;
      if (next.at > from)
        parts.push({ id: null, text: text.slice(from, next.at) });
      from = next.at + next.name.length;
      parts.push({ id: next.id ?? null, text: next.name });
    }
    if (from < text.length) parts.push({ id: null, text: text.slice(from) });
    return parts;
  });
}
