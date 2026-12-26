import { BadRequestException } from '@nestjs/common';
import { FIRST_SEASON } from '@sfl/domain';
import { refusal } from 'src/shared/utils/refusal';

/** A season is its end year, from the first season with statistics on. */
export function seasonParam(value: string): number {
  const year = Number(value);
  if (!/^\d{4}$/.test(value) || year < FIRST_SEASON || year > 2100) {
    throw new BadRequestException(refusal('INVALID_SEASON'));
  }
  return year;
}
