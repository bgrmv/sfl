import { plural } from '../words';

export const EN = {
  loading: 'Loading…',
  options: 'Options',
  form: {
    label: 'Form:',
    /** After the outcome of a game with an injury in one half */
    hurt: 'injured in a half',
    injured: 'Injured',
    noHalf: 'no half finished',
    unknown: 'Unknown',
    noHalves: 'the halves of the transfer are not entered',
  },
  metric: {
    about: (name: string) => `About ${name}`,
    example: 'Example:',
  },
  fan: 'Fan',
  inMemory: 'In memory',
  shirt: (number: number) => `Number ${number}`,
  shirtCaptain: (number: number) => `Number ${number}, captain`,
  systems: 'Scoring system',
  ribbon: {
    label: 'Saturdays of the season',
    legend: 'What the cells look like',
    /** The word on the cell of the next game: short, there is room for four letters */
    saturday: 'SAT',
    draw: 'draw',
    won: (winner: string) => `${winner} won`,
    /** The name of a state in the legend */
    names: {
      played: 'Played',
      confirm: 'Your turn',
      draft: 'Waits for others',
      new: 'To finish',
      next: 'Next game',
      future: 'Planned',
      missed: 'No record',
      skipped: 'Skipped',
    },
    /** What the hint of a cell says after the number and the date */
    states: {
      played: 'played',
      confirm: 'your turn: waits for your confirmation',
      draft: 'waiting for others to confirm',
      new: 'not finished, anyone can continue',
      next: 'next game',
      future: 'planned',
      missed: 'no record',
      skipped: 'skipped, no game that week',
    },
  },
  charts: {
    trend: 'Trend',
    bars: 'Bar chart',
    style: (axes: string) => `Style of play: ${axes}`,
    north: 'North · sea',
    south: 'South · dunes',
    lineup: (players: number, names: string) =>
      `Line-up map, ${players} players: ${names}`,
    and: (a: string | number, b: string | number) => `${a} and ${b}`,
    halfTime: 'Half-time',
    start: 'Start',
    inOrder: 'Goals in order',
    end: 'End',
    course: (a: string, b: string, scores: string) =>
      `${a} against ${b}, the score after each goal: ${scores}`,
  },
  date: { day: 'Day', month: 'Month', year: 'Year' },
  month: {
    label: 'Month calendar',
    /** From Monday to Sunday */
    days: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    kinds: {
      played: 'played',
      next: 'next game',
      planned: 'planned',
      birthday: 'birthday',
      skipped: 'skipped',
    },
  },
  goals: {
    ofHalf: (half: string) => `Goals of the ${half}`,
    noneInHalf: 'No goals in this half.',
    inOrder: 'Goals in the order they were scored',
    none: 'No goals recorded.',
    points: 'Points of the author for the goal',
    /** Read after the points: "+2 points for the author" */
    forAuthor: 'points for the author',
    doubleHint: 'An assist before a header counts double',
    double: 'counts double',
    legend: 'Legend',
  },
  table: {
    filters: 'Table filters',
    column: 'Filter column',
    condition: 'Filter condition',
    value: 'Filter value',
    choose: 'Choose…',
    enter: 'value',
    add: 'Add filter',
    clear: 'Clear all',
    active: 'Active filters',
    remove: (field: string) => `Remove filter ${field}`,
    ready: 'Filters',
    any: (field: string) => `${field}: any`,
    more: 'More filters',
    sortBy: 'Sort by',
    noSort: 'Default',
    ascending: 'Ascending',
    descending: 'Descending',
    is: 'is',
    isNot: 'is not',
    contains: 'contains',
    notContains: 'does not contain',
  },
  season: 'Season',
  select: {
    choose: 'Choose',
    clear: (label: string) => `Clear ${label}`,
    filtersOf: (label: string) => `Filters of ${label}`,
    chosen: (label: string) => `Chosen, ${label}`,
    remove: (option: string) => `Remove ${option}`,
    count: (n: number) => `${n} chosen`,
    options: (n: number) =>
      `${n} ${plural('en', n, { one: 'option', other: 'options' })}`,
    nothing: 'Nothing matches. Clear the search.',
    nothingFiltered: 'Nothing matches. Clear the search or switch a filter.',
    /** The name of the button that turns "is" into "is not" */
    turn: (filter: string, now: string) => `${filter}: ${now}, press to switch`,
  },
  position: {
    label: 'Position',
    /** Read out for an empty choice */
    none: 'none',
    direction: 'Direction',
    chooseDirection: 'Choose a direction',
    choosePosition: 'Choose a position',
    /** The key of "no position" on a narrow button */
    nobody: 'None',
  },
};

export type KitTexts = typeof EN;
