// English texts that a visitor would still read on a translated page (S10.204): in the templates
// and in the strings of the code. Only the parts of the site in TRANSLATED are checked.
import {
  parseTemplate,
  RecursiveAstVisitor,
  TmplAstRecursiveVisitor,
  tmplAstVisitAll,
} from '@angular/compiler';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

/** Attributes that people read or hear; the rest (type, class, routerLink) are for the machine. */
const SPOKEN =
  /^(title|label|text|lead|hint|alt|placeholder|caption|heading|eyebrow|note|sub|link-?label|empty|aria-(label|description|roledescription|valuetext))$/i;

/** The same on all languages (GLOSSARY, «Названия на трёх языках»). */
const SAME =
  /\b(SFL|VS|MVPs?|BMW|HONDA|Google( Calendar)?|YouTube|Telegram|Instagram|Facebook|GitHub|S\d\d\/\d\d|MB|GB|JPEG|PNG|WebP|HEIC|URL|GK|DEF|MID|FWD)\b/g;

/** Keys of the data that look like words. */
const KEYS = new Set(['Ancient', 'Positional', 'None']);

const letters = text => text.replace(SAME, '').replace(/&\w+;/g, '');
/** Words of a text node: two letters in a row are enough. */
const isText = text => /[A-Za-z]{2}/.test(letters(text));
/** A string of the code is prose when it has a capital with a word, or words with a space. */
const isProse = text =>
  /^[A-Z][a-z]+([ ,.:!?…]|$)/.test(letters(text).trim()) ||
  (/[a-z]{2,}[,:]? [a-z]{2,}/i.test(letters(text)) &&
    !/\b(repeat|minmax)\(/.test(text));

function templateTexts(source, file) {
  const found = [];
  const say = (text, kind) =>
    found.push(`${kind}: ${text.replace(/\s+/g, ' ').trim()}`);
  const expressions = new (class extends RecursiveAstVisitor {
    visitLiteralPrimitive(ast) {
      const { value } = ast;
      if (typeof value === 'string' && isProse(value) && !KEYS.has(value))
        say(value, 'expression');
    }
  })();
  const { nodes, errors } = parseTemplate(source, file, {
    preserveWhitespaces: false,
  });
  if (errors?.length) throw new Error(`${file}: ${errors[0].msg}`);
  const visitor = new (class extends TmplAstRecursiveVisitor {
    visitText(text) {
      if (isText(text.value)) say(text.value, 'text');
    }
    visitBoundText(text) {
      const { ast } = text.value;
      for (const part of ast.strings ?? []) if (isText(part)) say(part, 'text');
      expressions.visit(ast);
    }
    visitTextAttribute(attribute) {
      if (SPOKEN.test(attribute.name) && isText(attribute.value))
        say(attribute.value, attribute.name);
    }
    visitBoundAttribute(attribute) {
      expressions.visit(attribute.value);
    }
  })();
  tmplAstVisitAll(visitor, nodes);
  return found;
}

const EQUALITY = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);

/** Strings of the code that are never on the page: imports, keys, errors for a developer. */
function isInternal(node) {
  const { parent } = node;
  // A value that is only compared is never shown: `case 'Enter':`, `x === 'Home'`, `['End'].includes(x)`
  if (ts.isCaseClause(parent) && parent.expression === node) return true;
  if (ts.isBinaryExpression(parent) && EQUALITY.has(parent.operatorToken.kind))
    return true;
  if (
    ts.isArrayLiteralExpression(parent) &&
    ts.isPropertyAccessExpression(parent.parent) &&
    parent.parent.name.text === 'includes'
  )
    return true;
  for (let at = node.parent; at; at = at.parent) {
    if (ts.isImportDeclaration(at) || ts.isExportDeclaration(at)) return true;
    if (ts.isTypeNode(at) || ts.isThrowStatement(at)) return true;
    if (
      ts.isCallExpression(at) &&
      /^(console\.|inject$)/.test(at.expression.getText())
    )
      return true;
    if (
      ts.isPropertyAssignment(at) &&
      /^(selector|styles|styleUrl|templateUrl|host)$/.test(at.name.getText())
    )
      return true;
  }
  return ts.isPropertyAssignment(node.parent) && node.parent.name === node;
}

/** The texts of one file: `line: kind: text`. A line with `i18n-same` is meant to be as it is. */
export function untranslated(source, file = 'file.ts') {
  if (file.endsWith('.html')) return templateTexts(source, file);
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const lines = source.split('\n');
  const found = [];
  const visit = node => {
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText() === 'template' &&
      ts.isStringLiteralLike(node.initializer)
    ) {
      found.push(...templateTexts(node.initializer.text, file));
      return;
    }
    const text =
      ts.isStringLiteralLike(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
        ? node.text
        : null;
    if (text && isProse(text) && !KEYS.has(text) && !isInternal(node)) {
      const { line } = tree.getLineAndCharacterOfPosition(node.getStart());
      if (!/i18n-same/.test(`${lines[line - 1] ?? ''}${lines[line]}`))
        found.push(`string: ${text.replace(/\s+/g, ' ').trim()}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

/** What is in three languages already; a page comes here with its story. The admin area: S10.207. */
export const TRANSLATED = [
  'src/app/beta-welcome.ts',
  'src/entities/comment/ui',
  'src/entities/game/lib/duel-rows.ts',
  'src/entities/game/lib/game-card.ts',
  'src/entities/game/lib/season-ribbon.ts',
  'src/entities/game/lib/team-label.ts',
  'src/entities/game/model/game-stage.ts',
  'src/entities/game/ui',
  'src/entities/media/ui',
  'src/entities/player/lib/captain-pairs.ts',
  'src/entities/player/lib/player-options.ts',
  'src/entities/player/lib/player-stats.ts',
  'src/entities/player/ui',
  'src/entities/team',
  'src/features/auth-sign-in',
  'src/features/avatar-edit',
  'src/features/captains-next/model',
  'src/features/captains-next/ui',
  'src/features/registration/ui',
  'src/pages/auth-sign-in',
  'src/pages/captains-board',
  'src/pages/compare',
  'src/pages/connect/ui/connect-invitation.page.ts',
  'src/pages/game-board',
  'src/pages/games-board',
  'src/pages/home/model',
  'src/pages/home/ui/birthdays-card.component.ts',
  'src/pages/home/ui/home-last-game.ts',
  'src/pages/home/ui/home-layout.ts',
  'src/pages/home/ui/home-season-strip.ts',
  'src/pages/notifications',
  'src/pages/player-board',
  'src/pages/players-board',
  'src/pages/profile/ui',
  'src/pages/register',
  'src/shared/config/metric-catalog.ts',
  'src/shared/i18n/league/author-text.ts',
  'src/shared/lib/dates/saturdays.ts',
  'src/shared/lib/position-text.ts',
  'src/shared/lib/season-label.ts',
  'src/shared/lib/table-query.ts',
  'src/shared/ui/kit/charts.ts',
  'src/shared/ui/kit/date-input.ts',
  'src/shared/ui/kit/fan-mark.ts',
  'src/shared/ui/kit/filter-chips.ts',
  'src/shared/ui/kit/game-charts.ts',
  'src/shared/ui/kit/goal-feed.ts',
  'src/shared/ui/kit/memorial-ribbon.ts',
  'src/shared/ui/kit/metric-hint.ts',
  'src/shared/ui/kit/mvp-medal.ts',
  'src/shared/ui/kit/position-badge.ts',
  'src/shared/ui/kit/position-choice.ts',
  'src/shared/ui/kit/position-select.ts',
  'src/shared/ui/kit/ribbon-mark.ts',
  'src/shared/ui/kit/ribbon.ts',
  'src/shared/ui/kit/season-list.ts',
  'src/shared/ui/kit/select-options.ts',
  'src/shared/ui/kit/select.ts',
  'src/shared/ui/kit/shirt.ts',
  'src/shared/ui/kit/system-switch.ts',
  'src/shared/ui/kit/table.ts',
  'src/shared/ui/kit/team-name.ts',
];

export function filesOf(path) {
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).flatMap(name => {
    const at = join(path, name);
    if (statSync(at).isDirectory()) return name === 'i18n' ? [] : filesOf(at);
    return /\.(ts|html)$/.test(name) && !/\.(spec|test)\.ts$/.test(name)
      ? [at]
      : [];
  });
}

export function report(root, paths) {
  return paths
    .flatMap(path => filesOf(join(root, path)))
    .flatMap(file =>
      untranslated(readFileSync(file, 'utf8'), file).map(
        text => `${relative(root, file)}: ${text}`,
      ),
    );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const asked = process.argv.slice(2);
  const lines = report(process.cwd(), asked.length ? asked : TRANSLATED);
  console.log(lines.join('\n'));
  console.log(`${lines.length} English texts`);
}
