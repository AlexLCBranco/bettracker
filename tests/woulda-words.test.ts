// BT-167: "Woulda won" / "Woulda lost" everywhere on screen: no text in the app or the whiteboard's kit says "Would have won".
import { globSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const OLD = /would[\s-]+have\s*(been\s*)?(won|lost|void|cleared|$)/i;

/** Every piece of text in a source file: strings, templates and JSX text, never comments. */
function texts(file: string, source = readFileSync(file, 'utf8')): string[] {
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isJsxText(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) out.push(n.text.trim());
    ts.forEachChild(n, visit);
  };
  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return out;
}

describe('BT-167: woulda', () => {
  it('no shown text says "would have won" or "would have lost"', () => {
    const files = globSync('src/**/*.{ts,tsx}');
    expect(files.length).toBeGreaterThan(100);
    expect(files.flatMap((f) => texts(f).filter((t) => OLD.test(t)).map((t) => `${f}: ${t}`))).toEqual([]);
  });

  it('the check sees text and skips comments', () => {
    const found = (source: string) => texts('x.tsx', source).filter((t) => OLD.test(t)).length;
    expect(found("const a = 'Would have won';")).toBe(1);
    expect(found('const a = <b>it would have lost</b>;')).toBe(1);
    expect(found('const a = `${p} would have been ${r}`;')).toBe(1);
    expect(found("// would have won\nconst a = 'would have paid';")).toBe(0);
  });
});
