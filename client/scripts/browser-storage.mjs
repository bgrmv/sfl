// What the site keeps in the browser and which other sites it names (S8.16, ADR 0039).
// The code is compared with the list the visitor reads (src/shared/config/browser-storage.ts)
// and with docs/cookies.md.
//
//   node --test scripts/browser-storage.test.mjs   the sources of the client and the server
//   node scripts/browser-storage.mjs               the built client (dist/), libraries included
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RECORD = 'client/src/shared/config/browser-storage.ts';
const DOCS = 'docs/cookies.md';
const CONSENT = 'необязательное требует согласия посетителя (ADR 0039)';

const STORAGES = ['localStorage', 'sessionStorage'];
const METHODS = ['getItem', 'setItem', 'removeItem'];
/** Other ways to keep something: none is used, and the check cannot read their keys. */
const OTHER = ['indexedDB', 'cookieStore', 'caches', 'serviceWorker'];

const isText = node =>
  ts.isStringLiteral(node) || ts.isTemplateLiteralToken(node);
const bare = node =>
  ts.isAsExpression(node) || ts.isParenthesizedExpression(node)
    ? bare(node.expression)
    : node;

function parse(name, text) {
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const constants = new Map();
  const exported = new Map();
  const imported = new Map();
  for (const s of file.statements) {
    if (ts.isVariableStatement(s))
      for (const d of s.declarationList.declarations) {
        const value = d.initializer && bare(d.initializer);
        if (!value || !ts.isStringLiteralLike(value)) continue;
        constants.set(d.name.getText(), value.text);
        if (s.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword))
          exported.set(d.name.getText(), d.name.getText());
      }
    const names = s.importClause?.namedBindings ?? s.exportClause;
    for (const e of names?.elements ?? []) {
      const from = (e.propertyName ?? e.name).text;
      if (ts.isImportDeclaration(s))
        imported.set(e.name.text, { from, module: s.moduleSpecifier.text });
      else exported.set(e.name.text, from);
    }
  }
  const valueOf = key => constants.get(exported.get(key));
  return { name, file, constants, imported, valueOf };
}

/** The value of a constant: of this file, or of the file it is imported from. */
function resolver(files) {
  return (file, name) => {
    if (file.constants.has(name)) return file.constants.get(name);
    const link = file.imported.get(name);
    if (!link) return undefined;
    const same = files.filter(
      f =>
        basename(f.name).replace(/\.ts$/, '') ===
        basename(link.module).replace(/\.ts$/, ''),
    );
    // An index file only passes the name on: then every file that exports it must agree
    const values = new Set(
      [same, files]
        .map(list => list.map(f => f.valueOf(link.from)).filter(v => v != null))
        .find(list => list.length),
    );
    return values.size === 1 ? [...values][0] : undefined;
  };
}

/** Keys, addresses and what cannot be checked, by the text of the files: `{ path: text }`. */
export function readCode(sources) {
  const files = Object.entries(sources).map(([n, text]) => parse(n, text));
  const valueOf = resolver(files);
  const items = [];
  const hosts = new Set();
  const problems = [];

  for (const file of files) {
    const refuse = (node, why) => {
      const { line } = file.file.getLineAndCharacterOfPosition(node.getStart());
      problems.push(`${file.name}:${line + 1}: ${why}`);
    };
    const textOf = node => {
      const value = node && bare(node);
      if (!value) return undefined;
      if (ts.isStringLiteralLike(value)) return value.text;
      return ts.isIdentifier(value) ? valueOf(file, value.text) : undefined;
    };
    const keep = (call, place, erases) => {
      const key = textOf(call.arguments[0]);
      if (key === undefined)
        refuse(call, `${place}: ключ должен быть строкой или константой`);
      else items.push({ key, place, erases, file: file.name });
    };

    const visitStorage = node => {
      const place = node.text;
      const whole =
        ts.isPropertyAccessExpression(node.parent) && node.parent.name === node
          ? node.parent
          : node;
      const access = whole.parent;
      if (ts.isTypeOfExpression(access)) return;
      const method =
        ts.isPropertyAccessExpression(access) &&
        access.expression === whole &&
        ts.isCallExpression(access.parent) &&
        access.parent.expression === access
          ? access.name.text
          : null;
      if (method === 'clear') return;
      if (METHODS.includes(method))
        keep(access.parent, place, method === 'removeItem');
      else
        refuse(node, `${place}: только ${place}.setItem(КЛЮЧ, …) и подобные`);
    };

    const visitAddress = node => {
      let text = node.text;
      if (
        /https?:\/\/$/.test(text) &&
        (ts.isTemplateHead(node) || ts.isTemplateMiddle(node))
      ) {
        const span = ts.isTemplateHead(node)
          ? node.parent.templateSpans[0]
          : node.parent.parent.templateSpans[
              node.parent.parent.templateSpans.indexOf(node.parent) + 1
            ];
        const host = textOf(span.expression);
        if (host === undefined)
          return refuse(node, 'адрес чужого сайта известен только при работе');
        text += host;
      }
      for (const host of hostsOf(text)) hosts.add(host);
    };

    const visit = node => {
      if (ts.isIdentifier(node)) {
        // `{ localStorage: 'text' }` is a name of a field
        if (ts.isPropertyAssignment(node.parent) && node.parent.name === node)
          return;
        if (STORAGES.includes(node.text)) visitStorage(node);
        else if (OTHER.includes(node.text))
          refuse(node, `${node.text}: такое хранилище не описано`);
      } else if (
        isText(node) &&
        ts.isElementAccessExpression(node.parent) &&
        [...STORAGES, ...OTHER, 'cookie'].includes(node.text)
      ) {
        refuse(node, `${node.text}: обращение по строке не проверить`);
      } else if (isText(node)) {
        visitAddress(node);
      } else if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isPropertyAccessExpression(node.left) &&
        node.left.name.text === 'cookie'
      ) {
        refuse(node, 'cookie ставит только сервер');
      } else if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        /^(cookie|clearCookie)$/.test(node.expression.name.text)
      ) {
        keep(node, 'cookie', node.expression.name.text === 'clearCookie');
      }
      ts.forEachChild(node, visit);
    };
    visit(file.file);
  }
  return { items, hosts, problems };
}

/** `https://*.site.lv/x` gives `*.site.lv`; an address without a site gives nothing. */
function hostsOf(text) {
  return [...text.matchAll(/https?:\/\/([\w*-]+(?:\.[\w*-]+)*)/g)].map(m =>
    m[1].toLowerCase(),
  );
}

/** The list the page shows; the file is plain data, so it runs without Angular. */
export function readRecord() {
  const text = readFileSync(join(root, RECORD), 'utf8');
  const { outputText } = ts.transpileModule(text, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  new Function('exports', outputText)(exports);
  return { items: exports.BROWSER_STORAGE, erased: exports.ERASED_KEYS };
}

/** The first column of a table row is a name in backticks; three kinds of place, the rest are sites. */
export function readDocs(text = readFileSync(join(root, DOCS), 'utf8')) {
  const items = [];
  const hosts = [];
  for (const [, name, second] of text.matchAll(
    /^\|\s*`([^`]+)`\s*\|\s*`?([^|`]*?)`?\s*\|/gm,
  ))
    if ([...STORAGES, 'cookie'].includes(second))
      items.push({ key: name, place: second });
    else hosts.push(name);
  return { items, hosts };
}

const nameOf = i => `${i.place} «${i.key}»`;

const isKnown = (host, known) =>
  known.some(k =>
    k.startsWith('*.') ? host === k || host.endsWith(k.slice(1)) : host === k,
  );

function newHosts(docs, hosts) {
  return [...hosts]
    .filter(h => !isKnown(h, docs.hosts))
    .map(
      h => `чужой сайт ${h} не описан: добавьте строку в ${DOCS}; ${CONSENT}`,
    );
}

function newItems(record, items) {
  const listed = new Set(record.items.map(nameOf));
  return [
    ...new Set(
      items
        .filter(
          i =>
            !listed.has(nameOf(i)) &&
            !(i.erases && record.erased.includes(i.key)),
        )
        .map(
          i =>
            `${i.file}: ${nameOf(i)} не описан: добавьте запись в ${RECORD} и ${DOCS}; ${CONSENT}`,
        ),
    ),
  ];
}

export function compare(record, docs, found) {
  const written = new Set(found.items.filter(i => !i.erases).map(nameOf));
  const listed = record.items.map(nameOf);
  const inDocs = docs.items.map(nameOf);
  return [
    ...newItems(record, found.items),
    ...listed
      .filter(n => !written.has(n))
      .map(n => `${n} никто не пишет: уберите запись`),
    ...listed
      .filter(n => !inDocs.includes(n))
      .map(n => `${n} есть на странице, но не в ${DOCS}`),
    ...inDocs
      .filter(n => !listed.includes(n))
      .map(n => `${n} есть в ${DOCS}, но не на странице`),
    ...newHosts(docs, found.hosts),
  ];
}

function filesOf(folder, wanted) {
  return Object.fromEntries(
    readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
      .filter(f => f.isFile() && wanted(f.name))
      .map(f => join(f.parentPath, f.name))
      .map(path => [relative(root, path), readFileSync(path, 'utf8')]),
  );
}

const isSource = name =>
  /\.(ts|js)$/.test(name) &&
  !/\.(spec|test|stub|generated|d)\.ts$/.test(name) &&
  name !== 'test-setup.ts';

/** The sites that the edge proxy lets the page ask. */
export function policyHosts() {
  const caddy = readFileSync(join(root, 'deploy/caddy/sfl.caddy'), 'utf8');
  return hostsOf(/^\s*Content-Security-Policy\S* ".*"/m.exec(caddy)?.[0] ?? '');
}

/** The API of a local build is another address of this site. */
function ownHosts() {
  const path = join(root, 'client/src/environments/api-url.generated.ts');
  return existsSync(path) ? hostsOf(readFileSync(path, 'utf8')) : [];
}

/** The sources of the client and the server, and the sites the edge proxy lets the page ask. */
export function checkSources() {
  const client = readCode(filesOf('client/src', isSource));
  const server = readCode(filesOf('server-nest/src', isSource));
  return [
    ...client.problems,
    ...server.problems.filter(p => p.includes(': cookie')),
    ...compare(readRecord(), readDocs(), {
      items: [
        ...client.items,
        ...server.items.filter(i => i.place === 'cookie'),
      ],
      hosts: [...client.hosts, ...policyHosts()],
    }),
  ];
}

/** The built client: what a library brings is found only here. */
export function checkBuild(folder = 'client/dist/browser') {
  const { items, hosts, problems } = readCode(
    filesOf(folder, name => name.endsWith('.js')),
  );
  for (const text of Object.values(
    filesOf(folder, name => /\.(css|html)$/.test(name)),
  ))
    for (const host of hostsOf(
      text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, ''),
    ))
      hosts.add(host);
  return [
    ...problems,
    ...newItems(readRecord(), items),
    ...newHosts(
      readDocs(),
      [...hosts].filter(h => !ownHosts().includes(h)),
    ),
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(join(root, 'client/dist/browser/index.html'))) {
    console.error(
      'Нет сборки клиента: сначала pnpm --filter ./client build:prod',
    );
    process.exit(2);
  }
  const problems = checkBuild();
  for (const problem of problems) console.error(problem);
  process.exit(problems.length ? 1 : 0);
}
