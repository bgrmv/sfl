import { INestApplication } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { MetadataScanner, ModulesContainer } from '@nestjs/core';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { openApiRef, openApiSchemas } from '@sfl/schemas';

import {
  ANSWERS_KEY,
  type AnswerSchema,
} from './shared/decorators/answers.decorator';
import { IS_PUBLIC_KEY } from './shared/decorators/public.decorator';

/** A route as its controller declares it: what the document of Nest does not tell. */
export interface DeclaredRoute {
  operationId: string;
  method: string;
  isPublic: boolean;
  readsBody: boolean;
  answer?: AnswerSchema;
}

/** Every route of the app, read from the decorators of the controllers (S13.16). */
export function routesOf(app: INestApplication): DeclaredRoute[] {
  const scanner = new MetadataScanner();
  const routes: DeclaredRoute[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const { metatype } of module.controllers.values()) {
      if (typeof metatype !== 'function') continue;
      const { prototype } = metatype;
      for (const method of scanner.getAllMethodNames(prototype)) {
        const handler = prototype[method];
        // A method without an address is a helper of the controller
        if (Reflect.getMetadata('path', handler) === undefined) continue;
        // As Nest does it: the decorator of the method, else of the class
        const read = (key: string) =>
          Reflect.getMetadata(key, handler) ??
          Reflect.getMetadata(key, metatype);
        const args = Object.keys(
          Reflect.getMetadata(ROUTE_ARGS_METADATA, metatype, method) ?? {},
        );
        routes.push({
          operationId: `${metatype.name}_${method}`,
          method,
          isPublic: !!read(IS_PUBLIC_KEY),
          readsBody: args.some(a => a.startsWith(`${RouteParamtypes.BODY}:`)),
          answer: read(ANSWERS_KEY),
        });
      }
    }
  }
  return routes;
}

/**
 * The OpenAPI document of the API (S3.19, ADR 0018): the routes come from the
 * controllers, the bodies and the error answer from the zod schemas of
 * `@sfl/schemas`, so the description cannot drift from what is validated.
 */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('SFL docs')
    .setDescription(
      'The SFL API docs. Every answer is `{ ok: true, data }` or `{ ok: false, error }` (ADR 0011).',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build();
  const document = SwaggerModule.createDocument(app, config);

  document.components = {
    ...document.components,
    schemas: { ...document.components?.schemas, ...openApiSchemas() },
  };

  const declared = new Map(routesOf(app).map(r => [r.operationId, r]));
  for (const path of Object.values(document.paths)) {
    for (const [method, operation] of Object.entries(path)) {
      if (
        operation &&
        typeof operation === 'object' &&
        'responses' in operation
      ) {
        const route = declared.get(operation.operationId);
        if (route?.isPublic) operation.security = [];
        if (route?.answer) {
          const status =
            Object.keys(operation.responses).find(s => s.startsWith('2')) ??
            (method === 'post' ? '201' : '200');
          const { description = '' } = operation.responses[status] ?? {};
          operation.responses[status] = {
            description,
            content: { 'application/json': { schema: route.answer } },
          };
        }
        // Any route can answer with the error body
        operation.responses.default ??= {
          description: 'The error: `ok: false`, a stable `code`, a message',
          content: {
            'application/json': { schema: openApiRef('ErrorResponse') },
          },
        };
      }
    }
  }

  return document;
}
