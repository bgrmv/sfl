// The contract of the API (S3.19, ADR 0018): the OpenAPI document made from the
// controllers and the zod schemas is committed as `openapi.json`. A change of a
// route, a body or a schema shows up here; the author looks at the diff and
// updates the file: `UPDATE_OPENAPI=1 pnpm vitest run test/api/openapi.test.ts`.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildOpenApiDocument, routesOf } from '../../src/openapi';
import { bearer, createPlayers, gameBody, postGame } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

const FILE = resolve(__dirname, '../../openapi.json');

describe('API: OpenAPI contract', () => {
  let t: TestApp;
  let document: ReturnType<typeof buildOpenApiDocument>;

  beforeAll(async () => {
    t = await createTestApp();
    document = JSON.parse(JSON.stringify(buildOpenApiDocument(t.app)));
  });
  afterAll(() => t.close());

  it('equals the committed openapi.json', () => {
    if (process.env.UPDATE_OPENAPI) {
      writeFileSync(FILE, JSON.stringify(document, null, 2) + '\n');
    }

    expect(document).toEqual(JSON.parse(readFileSync(FILE, 'utf8')));
  });

  it('describes the bodies of a game with the schema, not by hand', () => {
    const body = (path: string, method: string) =>
      (document.paths[path] as any)[method].requestBody.content[
        'application/json'
      ].schema;

    expect(body('/rest/games', 'post')).toEqual({
      $ref: '#/components/schemas/GameInput',
    });
    expect(body('/rest/games/{id}', 'put')).toEqual({
      $ref: '#/components/schemas/GameInput',
    });
    expect(body('/rest/games/{id}', 'patch')).toEqual({
      $ref: '#/components/schemas/GameUpdateInput',
    });
  });

  it('every operation can answer with the common error body', () => {
    const operations = Object.values(document.paths).flatMap(path =>
      Object.values(path as object),
    ) as { responses: Record<string, any> }[];

    expect(operations.length).toBeGreaterThan(20);
    for (const operation of operations) {
      expect(operation.responses.default.content['application/json']).toEqual({
        schema: { $ref: '#/components/schemas/ErrorResponse' },
      });
    }
  });

  // S13.16: the document says what a route takes, what it answers and whether it needs a sign-in
  const routes = () => {
    const byId = new Map(
      Object.entries(document.paths).flatMap(([path, item]) =>
        Object.entries(item as Record<string, any>).map(
          ([method, operation]) =>
            [
              operation.operationId as string,
              { name: `${method.toUpperCase()} ${path}`, operation },
            ] as const,
        ),
      ),
    );
    const all = routesOf(t.app);
    // Every handler of the controllers is found in the document
    expect(all.map(r => r.operationId).filter(id => !byId.has(id))).toEqual([]);
    expect(all).toHaveLength(byId.size);
    return all.map(r => ({ ...r, ...byId.get(r.operationId)! }));
  };
  const described = (content?: Record<string, { schema?: object }>) =>
    !!content &&
    Object.values(content).every(
      c => c.schema && Object.keys(c.schema).length > 0,
    );

  it('every route that reads a body describes it with a schema', () => {
    const bare = routes()
      .filter(r => r.readsBody && !described(r.operation.requestBody?.content))
      .map(r => r.name);
    expect(bare).toEqual([]);
  });

  it('every reference points to a schema of the document', () => {
    const refs = [
      ...JSON.stringify(document).matchAll(/"\$ref":"([^"]*)"/g),
    ].map(m => m[1]);
    const known = Object.keys(document.components!.schemas!).map(
      name => `#/components/schemas/${name}`,
    );
    expect(refs.length).toBeGreaterThan(50);
    expect([...new Set(refs)].filter(ref => !known.includes(ref))).toEqual([]);
  });

  it('a public route needs no token, every other one does', () => {
    const wrong = routes()
      .filter(({ isPublic, operation }) => {
        const needs = operation.security ?? document.security;
        return isPublic === needs.length > 0;
      })
      .map(r => r.name);
    expect(wrong).toEqual([]);
  });

  it('every route describes its success: a schema, or a redirect', () => {
    const bare = routes()
      .filter(({ operation }) => {
        const success = Object.entries<any>(operation.responses).filter(
          ([status]) => /^[23]/.test(status),
        );
        return (
          !success.length ||
          success.some(
            ([status, r]) => status[0] === '2' && !described(r.content),
          )
        );
      })
      .map(r => r.name);
    expect(bare).toEqual([]);
  });

  it('the reads answer what the document says', async () => {
    const [a, b] = await createPlayers(t, 2);
    await postGame(t, gameBody([a.id, b.id], { number: 1 }));
    const query: Record<string, string> = {
      '/rest/comments': '?gameId=64b7f0f0f0f0f0f0f0f0f0f0',
      '/rest/charts/top-players': '?system=ancient&season=2024',
      '/rest/games/duel': '?season=2024&number=1',
      '/rest/stats/compare':
        '?a=64b7f0f0f0f0f0f0f0f0f0f0&b=64b7f0f0f0f0f0f0f0f0f0f1&season=all',
      '/rest/games/skipped': '?season=2024',
      '/rest/media/covers': '?gameIds=64b7f0f0f0f0f0f0f0f0f0f0',
    };
    const resolve = (schema: any): any =>
      schema?.$ref
        ? document.components!.schemas![schema.$ref.split('/').at(-1)]
        : schema?.allOf
          ? { ...resolve(schema.allOf[0]), nullable: true }
          : schema;
    const problems: string[] = [];
    const compare = (at: string, value: any, given: any) => {
      const schema = resolve(given);
      if (value === null || value === undefined) {
        if (!schema.nullable) problems.push(`${at}: no value`);
        return;
      }
      if (schema.type === 'array') {
        if (!Array.isArray(value)) problems.push(`${at}: not a list`);
        else
          value.forEach(item => compare(`${at}[]`, item, schema.items ?? {}));
        return;
      }
      for (const key of schema.required ?? []) {
        if (!(key in value)) problems.push(`${at}.${key}: missing`);
      }
      for (const [key, inner] of Object.entries(schema.properties ?? {})) {
        if (value[key] !== undefined && value[key] !== null) {
          compare(`${at}.${key}`, value[key], inner);
        }
      }
    };

    let asked = 0;
    for (const [path, item] of Object.entries(document.paths)) {
      const operation = (item as any).get;
      const schema =
        operation?.responses['200']?.content?.['application/json']?.schema;
      if (!schema || path.includes('{')) continue;
      const res = await t
        .api()
        .get(path + (query[path] ?? ''))
        .set('Authorization', bearer(t));
      expect(res.status, path).toBe(200);
      compare(path, res.body.data, schema);
      asked += 1;
    }
    expect([...new Set(problems)]).toEqual([]);
    expect(asked).toBeGreaterThan(20);
  });

  it('the version seen is optional: `If-Match` of a game (S13.15)', () => {
    for (const [path, method] of [
      ['/rest/games/{id}', 'put'],
      ['/rest/games/{id}', 'patch'],
      ['/rest/games/{id}/confirm', 'post'],
    ]) {
      const { parameters } = (document.paths[path] as any)[method];
      expect(parameters.filter((p: any) => p.in === 'header')).toEqual([
        expect.objectContaining({ name: 'if-match', required: false }),
      ]);
    }
  });
});
