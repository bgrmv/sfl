import { SetMetadata } from '@nestjs/common';
import { openApiRef, type OpenApiComponentName } from '@sfl/schemas';

export const ANSWERS_KEY = 'answers';

export type AnswerSchema = ReturnType<typeof openApiRef> | object;

/**
 * What a route answers with, for the OpenAPI document (S13.16): the name of a schema
 * of `@sfl/schemas`, `[name]` for a list, `null` for an answer without data, or a
 * schema for the few answers that have none there. The `data` of `{ ok: true, data }`.
 * `buildOpenApiDocument` puts it into the success response of the route; the
 * description and the status stay as `@ApiResponse` says. On a class: for all its routes.
 */
export const Answers = (
  answer: OpenApiComponentName | [OpenApiComponentName] | object | null,
) =>
  SetMetadata(
    ANSWERS_KEY,
    answer === null
      ? { nullable: true, enum: [null] }
      : typeof answer === 'string'
        ? openApiRef(answer)
        : Array.isArray(answer)
          ? { type: 'array', items: openApiRef(answer[0]) }
          : answer,
  );
