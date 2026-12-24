import { z } from 'zod';

type SchemaObject = Record<string, unknown>;

/** The body of a DTO that only the server has (ADR 0010), for `@ApiBody`. */
export const toOpenApi = (dto: z.ZodType): SchemaObject =>
  z.toJSONSchema(dto, {
    target: 'openapi-3.0',
    io: 'input',
    // A transform (a day into a date) is described by what goes into it
    unrepresentable: 'any',
  }) as SchemaObject;
