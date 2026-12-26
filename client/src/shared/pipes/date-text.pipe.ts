import { Pipe, PipeTransform } from '@angular/core';
import {
  dateTimeText,
  dayText,
  utcDay,
  weekdayText,
  type DateValue,
} from '../lib/dates';

const KINDS = { day: dayText, weekday: weekdayText, time: dateTimeText };

/**
 * A date in a template, instead of the `date` pipe of Angular (S10.175): `{{ at | sflDate: 'time' }}`.
 * Not pure: the same date reads otherwise after a change of the language (S10.202).
 */
@Pipe({ name: 'sflDate', pure: false })
export class DateTextPipe implements PipeTransform {
  transform(
    value: DateValue,
    kind: keyof typeof KINDS = 'day',
    zone: 'local' | 'UTC' = 'local',
  ): string {
    const at = zone === 'UTC' && value ? utcDay(new Date(value)) : value;
    return KINDS[kind](at);
  }
}
