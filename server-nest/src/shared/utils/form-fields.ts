import type { SchemaParser } from '../pipes/custom-pipe/zod-validation.pipe';

/** How a field of a form that is not a text is read. */
export type FieldReader = (text: string) => unknown;

export const list: FieldReader = text => text.split(',').filter(Boolean);
export const number: FieldReader = text => (text === '' ? null : Number(text));
export const orNull: FieldReader = text => (text === '' ? null : text);
export const json: FieldReader = text => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

/** A form (`multipart/form-data`) has only texts: turns the named ones into what the schema wants. */
export function formFields(
  schema: SchemaParser,
  readers: Record<string, FieldReader>,
): SchemaParser {
  return {
    safeParse: value =>
      schema.safeParse(
        Object.fromEntries(
          Object.entries((value ?? {}) as Record<string, unknown>).map(
            ([key, field]) => [
              key,
              typeof field === 'string' && Object.hasOwn(readers, key)
                ? readers[key](field)
                : field,
            ],
          ),
        ),
      ),
  };
}
