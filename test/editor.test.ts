// These tests check what the tree is for: the highlighting, the indentation
// of new lines, and folding.
import { describe, expect, test } from "bun:test";
import { EditorState } from "@codemirror/state";
import { ensureSyntaxTree, foldable, getIndentation, indentUnit } from "@codemirror/language";
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import { factor } from "../dist/index.js";

function stateFor(doc: string) {
  let state = EditorState.create({ doc, extensions: [factor(), indentUnit.of("    ")] });
  ensureSyntaxTree(state, doc.length, 5000);
  return state.update({}).state;
}

// The indentation of a new line typed at `‸`.
function indentAt(text: string) {
  const pos = text.indexOf("‸");
  const state = stateFor(text.slice(0, pos) + text.slice(pos + 1));
  return getIndentation(state, pos);
}

describe("indentation", () => {
  test("indents a definition's body", () => {
    expect(indentAt(": greet ( name -- )\n‸")).toBe(4);
    expect(indentAt(": greet ( name -- )\n    \"Hi \" prepend\n‸")).toBe(4);
  });

  test("puts the closing ; at the start of the definition", () => {
    expect(indentAt(": f ( -- )\n    1\n‸;")).toBe(0);
  });

  test("indents inside quotations and arrays", () => {
    expect(indentAt(": f ( -- )\n    [\n‸")).toBe(8);
    expect(indentAt(": f ( -- )\n    {\n        1\n‸}")).toBe(4);
  });

  test("keeps top-level lines at the start", () => {
    expect(indentAt("USING: kernel ;\n‸")).toBe(0);
    expect(indentAt(": f ( -- ) 1 ;\n‸")).toBe(0);
  });
});

describe("folding", () => {
  test("folds a definition after its stack effect", () => {
    const doc = ": f ( -- )\n    1\n    2 ;";
    const state = stateFor(doc);
    expect(foldable(state, 0, doc.indexOf("\n"))).toEqual({ from: doc.indexOf(")") + 1, to: doc.indexOf(";") });
  });

  test("folds quotations and arrays", () => {
    const doc = "{\n    1\n    2\n}";
    const state = stateFor(doc);
    expect(foldable(state, 0, 1)).toEqual({ from: 1, to: doc.length - 1 });
  });
});

describe("highlighting", () => {
  const highlighter = tagHighlighter([
    { tag: t.definitionKeyword, class: "defkw" },
    { tag: t.moduleKeyword, class: "modkw" },
    { tag: t.definition(t.function(t.variableName)), class: "def" },
    { tag: t.definition(t.typeName), class: "type" },
    { tag: t.definition(t.propertyName), class: "slot" },
    { tag: t.definition(t.variableName), class: "local" },
    { tag: t.function(t.variableName), class: "call" },
    { tag: t.special(t.variableName), class: "effect" },
    { tag: t.namespace, class: "vocab" },
    { tag: t.operator, class: "op" },
    { tag: t.number, class: "num" },
    { tag: t.string, class: "str" },
    { tag: t.character, class: "char" },
    { tag: t.bool, class: "bool" },
    { tag: t.lineComment, class: "comment" },
    { tag: t.modifier, class: "mod" },
    { tag: t.keyword, class: "kw" },
  ]);

  function classes(doc: string) {
    const state = stateFor(doc);
    const result: Record<string, string> = {};
    highlightTree(ensureSyntaxTree(state, doc.length)!, highlighter, (from, to, cls) => {
      result[doc.slice(from, to)] = cls;
    });
    return result;
  }

  test("tags definitions, calls and literals", () => {
    const c = classes(':: greet ( name -- ) name "Hi" 2 + print CHAR: a :> x t ; inline ! done');
    expect(c).toMatchObject({
      "::": "defkw", greet: "def", name: "call", '"Hi"': "str", "2": "num", "+": "op",
      print: "call", a: "char", x: "local", t: "bool", inline: "mod", "! done": "comment",
      ":>": "kw",
    });
  });

  test("tags vocabularies, classes and slots", () => {
    const c = classes("USING: kernel ;\nTUPLE: point x ;");
    expect(c).toMatchObject({ "USING:": "modkw", kernel: "vocab", "TUPLE:": "defkw", point: "type", x: "slot" });
  });

  test("tags stack effect names", () => {
    expect(classes(": f ( seq -- n ) ;")).toMatchObject({ seq: "effect", n: "effect" });
  });
});
