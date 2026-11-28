import { describe, expect, test } from "bun:test";
import { EditorState } from "@codemirror/state";
import { ensureSyntaxTree } from "@codemirror/language";
import { CompletionContext, CompletionResult, CompletionSource } from "@codemirror/autocomplete";
import { factor, builtinCompletionSource, localCompletionSource } from "../dist/index.js";

// `‸` marks the cursor.
function stateFor(text: string) {
  const pos = text.indexOf("‸");
  const doc = text.slice(0, pos) + text.slice(pos + 1);
  let state = EditorState.create({ doc, extensions: [factor()] });
  // EditorState.create only parses for a short time, so finish the parse.
  ensureSyntaxTree(state, doc.length, 5000);
  state = state.update({}).state;
  return { state, pos };
}

function complete(source: CompletionSource, text: string, explicit = false) {
  const { state, pos } = stateFor(text);
  return source(new CompletionContext(state, pos, explicit)) as CompletionResult | null;
}

function locals(text: string) {
  const result = complete(localCompletionSource, text);
  return result ? result.options.map((o) => o.label).sort() : null;
}

function builtins(text: string) {
  const result = complete(builtinCompletionSource, text);
  return result ? result.options.map((o) => o.label) : null;
}

describe("words defined in the file", () => {
  test("offers definitions anywhere in the file", () => {
    const names = locals(": a ( -- ) b‸ ;\n: helper ( -- ) ;\nCONSTANT: limit 10\nSYMBOL: counter");
    expect(names).toEqual(["a", "counter", "helper", "limit"]);
  });

  test("gives each definition a type", () => {
    const result = complete(localCompletionSource, ": sq ( n -- n ) dup * ;\nCONSTANT: n 1\nSYMBOL: s\ns‸");
    const types = Object.fromEntries(result!.options.map((o) => [o.label, o.type]));
    expect(types).toEqual({ sq: "function", n: "constant", s: "variable" });
  });

  test("offers generic words, aliases, symbols and constructors", () => {
    const text = "GENERIC: area ( s -- n )\nALIAS: size length\nSYMBOLS: x y ;\nC: <point> point\nq‸";
    expect(locals(text)).toEqual(["<point>", "area", "size", "x", "y"]);
  });

  test("offers a tuple's class, predicate and slot accessors", () => {
    const names = locals("TUPLE: point x { y integer } ;\n: f ( p -- ) p‸ ;");
    for (const name of ["point", "point?", "x>>", ">>x", "change-x", "y>>", ">>y", "change-y", "f"]) {
      expect(names).toContain(name);
    }
  });

  test("offers error classes and other classes with their predicates", () => {
    const names = locals("ERROR: bad-input value ;\nSINGLETON: none\nUNION: shape circle square ;\nb‸");
    for (const name of ["bad-input", "bad-input?", "value>>", "none", "none?", "shape", "shape?"]) {
      expect(names).toContain(name);
    }
  });
});

describe("locals", () => {
  test("offers the inputs of a :: definition in its body", () => {
    expect(locals(":: f ( alpha beta -- gamma ) a‸ ;")).toEqual(["alpha", "beta", "f"]);
  });

  test("doesn't offer the outputs or the inputs of a : definition", () => {
    expect(locals(": f ( alpha -- gamma ) a‸ ;")).toEqual(["f"]);
  });

  test("offers typed inputs without their colon, and skips row variables", () => {
    expect(locals(":: f ( ..a seq: sequence quot: ( x -- y ) -- ..a ) s‸ ;")).toEqual(["f", "quot", "seq"]);
  });

  test("offers the inputs of a M:: method", () => {
    expect(locals("M:: circle area ( c -- n ) c‸ ;")).toEqual(["c"]);
  });

  test("offers locals bound with :> after the binding only", () => {
    expect(locals(":: f ( -- ) 1 :> one 2 :> two o‸ ;")).toEqual(["f", "one", "two"]);
    expect(locals(":: f ( -- ) o‸ 1 :> one ;")).toEqual(["f"]);
  });

  test("offers several names bound at once", () => {
    expect(locals(":: f ( -- ) 1 2 :> ( x y ) x‸ ;")).toEqual(["f", "x", "y"]);
  });

  test("offers a mutable local and its setter", () => {
    expect(locals(":: f ( -- ) 0 :> count! c‸ ;")).toEqual(["count", "count!", "f"]);
  });

  test("keeps a :> binding inside its quotation", () => {
    expect(locals(":: f ( -- ) [ 1 :> inner ] call i‸ ;")).toEqual(["f"]);
    expect(locals(":: f ( -- ) [ 1 :> inner [ i‸ ] call ] call ;")).toEqual(["f", "inner"]);
  });

  test("offers the names of a [| quotation inside it", () => {
    expect(locals("[| a b | a‸ ]")).toEqual(["a", "b"]);
    expect(locals("[| a b | a ] x‸")).toEqual([]);
  });

  test("offers locals in code that is still being typed", () => {
    expect(locals(":: f ( word -- )\n    word length :> n\n    [ n‸ ")).toEqual(["f", "n", "word"]);
  });
});

describe("where nothing is offered", () => {
  test("not while a name is being defined", () => {
    expect(complete(localCompletionSource, ": squ‸ ( -- ) ;")).toBeNull();
    expect(complete(builtinCompletionSource, ": squ‸ ( -- ) ;")).toBeNull();
    expect(complete(localCompletionSource, "TUPLE: point x‸ ;")).toBeNull();
    expect(complete(localCompletionSource, ":: f ( -- ) 1 :> na‸ ;")).toBeNull();
  });

  test("not in a stack effect", () => {
    expect(complete(builtinCompletionSource, ": f ( se‸ -- ) ;")).toBeNull();
  });

  test("not in strings, comments or characters", () => {
    expect(complete(localCompletionSource, ': a ( -- ) ;\n"a‸"')).toBeNull();
    expect(complete(builtinCompletionSource, '"du‸"')).toBeNull();
    expect(complete(builtinCompletionSource, "! du‸")).toBeNull();
    expect(complete(builtinCompletionSource, "CHAR: a‸")).toBeNull();
  });
});

describe("vocabulary words", () => {
  test("offers common words from Factor's vocabularies", () => {
    const names = builtins(": f ( -- ) d‸ ;")!;
    for (const name of [
      "dup", "drop", "swap", "dip", "keep", "bi", "each", "map", "reduce", "filter", "if", "when",
      "curry", "length", "nth", "sum", "first", "append", "at", "set-at", ">upper", "sort", "split",
      "number>string", "<=>", "clump", "members", "print",
    ]) {
      expect(names).toContain(name);
    }
  });

  test("shows a word's stack effect and vocabulary", () => {
    const result = complete(builtinCompletionSource, ": f ( -- ) ma‸ ;")!;
    const map = result.options.find((o) => o.label == "map" && !o.apply)!;
    expect(map.detail).toBe("( ... seq quot: ( ... elt -- ... newelt ) -- ... newseq )");
    expect(map.info).toBe("sequences");
  });

  test("offers body parsing words in a definition, and definitions only at the top level", () => {
    const inBody = builtins(": f ( -- ) H‸ ;")!;
    expect(inBody).toContain("H{");
    expect(inBody).toContain(":>");
    expect(inBody).toContain("[|");
    expect(inBody).not.toContain("TUPLE:");
    const top = builtins("T‸")!;
    expect(top).toContain("TUPLE:");
    expect(top).toContain("USING:");
    expect(top).toContain("dup");
  });

  test("offers vocabulary names after USING: and IN:", () => {
    const names = builtins("USING: kernel ma‸ ;")!;
    expect(names).toContain("math");
    expect(names).toContain("math.functions");
    expect(names).toContain("sequences");
    expect(names).not.toContain("dup");
    expect(builtins("USE: s‸")).toContain("sequences");
    expect(builtins("USING: kernel ma‸")).toContain("math");
    expect(builtins("USING: kernel\n    ma‸\n\n: f ( -- ) ;")).toContain("math");
    expect(complete(localCompletionSource, ": a ( -- ) ;\nUSING: a‸ ;")).toBeNull();
  });

  test("starts the completion at the start of the word", () => {
    expect(complete(builtinCompletionSource, "[ >up‸ ]")!.from).toBe(2);
    expect(complete(builtinCompletionSource, "  ‸", true)!.from).toBe(2);
    expect(complete(builtinCompletionSource, "  ‸")).toBeNull();
  });
});

describe("snippets", () => {
  function snippets(text: string) {
    const result = complete(builtinCompletionSource, text)!;
    return result.options.filter((o) => o.apply).map((o) => `${o.label} (${o.detail})`);
  }

  test("offers the definition snippets at the top level", () => {
    const names = snippets("T‸");
    for (const s of [
      ": (word definition)", ":: (word definition with locals)", "USING: (vocabulary header)",
      "TUPLE: (tuple class)", "M: (method)", "GENERIC: (generic word)",
    ]) {
      expect(names).toContain(s);
    }
  });

  test("offers the combinator snippets in a body", () => {
    const names = snippets(": f ( -- ) i‸ ;");
    for (const s of ["if (two branches)", "when (branch if true)", "each (loop over a sequence)", "cond (conditions)", "[| (quotation with locals)"]) {
      expect(names).toContain(s);
    }
    expect(names).not.toContain(": (word definition)");
  });

  test("inserts an if with two quotations", () => {
    const { state, pos } = stateFor(": f ( ? -- ) if‸ ;");
    const result = builtinCompletionSource(new CompletionContext(state, pos, false)) as CompletionResult;
    const snippet = result.options.find((o) => o.label == "if" && o.apply)!;
    const view = { state, dispatch: (tr: any) => { view.state = tr.state; } } as any;
    (snippet.apply as Function)(view, snippet, result.from, pos);
    expect(view.state.doc.toString()).toBe(": f ( ? -- ) [ then ] [ else ] if ;");
  });
});
