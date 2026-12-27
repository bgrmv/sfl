import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PersonDirectory } from './person-directory';
import { PeopleTextComponent, type NamedPerson } from './people-text';

const render = (text: string, people: readonly NamedPerson[]) => {
  TestBed.inject(PersonDirectory).learn(
    people.map(p => ({ id: p.id!, user: { name: p.name, initials: 'XY' } })),
  );
  const fixture = TestBed.createComponent(PeopleTextComponent);
  fixture.componentRef.setInput('text', text);
  fixture.componentRef.setInput('people', people);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return {
    text: el.textContent,
    names: [...el.querySelectorAll('sfl-person-name')].map(n => n.textContent),
  };
};

describe('PeopleTextComponent: a sentence with people (S10.95)', () => {
  it('the text stays as it is and every person in it has the hint', () => {
    const line = 'Goals: Ivan P. ×2, Oleg K. (pen.)';
    expect(
      render(line, [
        { id: 'o', name: 'Oleg K.' },
        { id: 'i', name: 'Ivan P.' },
      ]),
    ).toEqual({ text: line, names: ['Ivan P.', 'Oleg K.'] });
  });

  it('of two names at one place the longer one is meant', () => {
    expect(
      render('Ivan P. #7 leads', [
        { id: 'i', name: 'Ivan P.' },
        { id: 'j', name: 'Ivan P. #7' },
      ]).names,
    ).toEqual(['Ivan P. #7']);
  });

  it('nobody is named: only the text', () => {
    expect(render('No goals', [])).toEqual({ text: 'No goals', names: [] });
  });
});
