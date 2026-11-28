import { syntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { SyntaxNode } from "@lezer/common";
import {
  Completion,
  CompletionContext,
  CompletionResult,
  CompletionSource,
  snippetCompletion,
} from "@codemirror/autocomplete";
import { vocabularyWords } from "./vocabulary";

// A Factor word is any run of characters apart from whitespace and `"`.
const wordPattern = /^[^\s"]*$/;

// Nothing is offered inside these, or while a new name is being typed.
const dontComplete = new Set([
  "String", "RawString", "Regexp", "LineComment", "Character", "Escaped", "Number",
  "DefName", "TypeName", "SlotName", "LocalName", "StackEffect", "EffectCall", "WordList",
]);

function ancestor(node: SyntaxNode | null, names: Set<string>) {
  for (let cur = node; cur; cur = cur.parent) if (names.has(cur.name)) return cur;
  return null;
}

/// The parsing words that start a definition or a declaration. They are
/// offered at the top level.
export const definitionWords: [string, string][] = [
  ["USING:", "import vocabularies"], ["USE:", "import a vocabulary"], ["IN:", "set the vocabulary"],
  ["FROM:", "import some words"], ["EXCLUDE:", "import all but some words"],
  ["QUALIFIED:", "import with a prefix"], ["QUALIFIED-WITH:", "import with a prefix"],
  ["RENAME:", "import a word with a new name"],
  [":", "define a word"], ["::", "define a word with locals"], ["MEMO:", "define a memoized word"],
  ["MEMO::", "define a memoized word with locals"], ["MACRO:", "define a macro"],
  ["MACRO::", "define a macro with locals"], ["TYPED:", "define a typed word"],
  ["TYPED::", "define a typed word with locals"], ["SYNTAX:", "define a parsing word"],
  ["GENERIC:", "define a generic word"], ["GENERIC#:", "define a generic word"],
  ["HOOK:", "define a hook word"], ["MATH:", "define a math generic"],
  ["M:", "define a method"], ["M::", "define a method with locals"],
  ["TUPLE:", "define a tuple class"], ["ERROR:", "define an error class"],
  ["CONSTANT:", "define a constant"], ["SYMBOL:", "define a symbol"], ["SYMBOLS:", "define symbols"],
  ["SINGLETON:", "define a singleton class"], ["SINGLETONS:", "define singleton classes"],
  ["MIXIN:", "define a mixin class"], ["INSTANCE:", "add a class to a mixin"],
  ["UNION:", "define a union class"], ["INTERSECTION:", "define an intersection class"],
  ["PREDICATE:", "define a predicate class"], ["ALIAS:", "define an alias"],
  ["C:", "define a constructor"], ["DEFER:", "declare a word"], ["SLOT:", "define slot accessors"],
  ["INITIALIZED-SYMBOL:", "define a symbol with a value"], ["MAIN:", "set the main word"],
  ["<PRIVATE", "start private words"], ["PRIVATE>", "end private words"],
  ["inline", "declare the word inline"], ["recursive", "declare the word recursive"],
  ["foldable", "declare the word foldable"], ["flushable", "declare the word flushable"],
];

/// The parsing words and literals used inside a definition.
export const bodyWords: [string, string][] = [
  ["[", "quotation"], ["'[", "fried quotation"], ["[|", "quotation with locals"],
  ["[let", "block with locals"], [":>", "bind a local"], ["{", "array"], ["V{", "vector"],
  ["H{", "hashtable"], ["HS{", "hash set"], ["T{", "tuple"], ["B{", "byte array"],
  ["qw{", "array of strings"], ["$[", "literal computed when parsed"], ["CHAR:", "character"],
  ["POSTPONE:", "push a word"], ["\\", "push a word"], ["R/", "regular expression"],
  ["call(", "call with a stack effect"], ["execute(", "execute with a stack effect"],
  ["t", "true"], ["f", "false"], ["_", "fry placeholder"], ["@", "fry placeholder to call"],
];

const topSnippets = [
  snippetCompletion(": ${name} ( ${in} -- ${out} )\n\t${} ;", {
    label: ":", detail: "word definition", type: "keyword",
  }),
  snippetCompletion(":: ${name} ( ${in} -- ${out} )\n\t${} ;", {
    label: "::", detail: "word definition with locals", type: "keyword",
  }),
  snippetCompletion("USING: ${kernel} ;\nIN: ${vocab}\n${}", {
    label: "USING:", detail: "vocabulary header", type: "keyword",
  }),
  snippetCompletion("TUPLE: ${name} ${slot} ;", {
    label: "TUPLE:", detail: "tuple class", type: "keyword",
  }),
  snippetCompletion("ERROR: ${name} ${slot} ;", {
    label: "ERROR:", detail: "error class", type: "keyword",
  }),
  snippetCompletion("GENERIC: ${name} ( ${obj} -- ${result} )", {
    label: "GENERIC:", detail: "generic word", type: "keyword",
  }),
  snippetCompletion("M: ${class} ${generic}\n\t${} ;", {
    label: "M:", detail: "method", type: "keyword",
  }),
  snippetCompletion("CONSTANT: ${name} ${value}", {
    label: "CONSTANT:", detail: "constant", type: "keyword",
  }),
];

const bodySnippets = [
  snippetCompletion("[ ${then} ] [ ${else} ] if", { label: "if", detail: "two branches", type: "keyword" }),
  snippetCompletion("[ ${} ] when", { label: "when", detail: "branch if true", type: "keyword" }),
  snippetCompletion("[ ${} ] unless", { label: "unless", detail: "branch if false", type: "keyword" }),
  snippetCompletion("{\n\t{ [ ${test} ] [ ${result} ] }\n\t[ ${default} ]\n} cond", {
    label: "cond", detail: "conditions", type: "keyword",
  }),
  snippetCompletion("{\n\t{ ${value} [ ${result} ] }\n\t[ ${default} ]\n} case", {
    label: "case", detail: "cases", type: "keyword",
  }),
  snippetCompletion("[ ${} ] each", { label: "each", detail: "loop over a sequence", type: "keyword" }),
  snippetCompletion("[ ${} ] map", { label: "map", detail: "map a sequence", type: "keyword" }),
  snippetCompletion("[ ${} ] filter", { label: "filter", detail: "filter a sequence", type: "keyword" }),
  snippetCompletion("${0} [ ${} ] reduce", { label: "reduce", detail: "fold a sequence", type: "keyword" }),
  snippetCompletion("[ ${} ] times", { label: "times", detail: "repeat", type: "keyword" }),
  snippetCompletion("[ ${} ] [ ${} ] bi", { label: "bi", detail: "two quotations on one value", type: "keyword" }),
  snippetCompletion("[ ${} ] keep", { label: "keep", detail: "call and keep the value", type: "keyword" }),
  snippetCompletion("[ ${} ] dip", { label: "dip", detail: "call under the top value", type: "keyword" }),
  snippetCompletion("[| ${x} | ${} ]", { label: "[|", detail: "quotation with locals", type: "keyword" }),
  snippetCompletion("'[ ${} ]", { label: "'[", detail: "fried quotation", type: "keyword" }),
];

const kinds: Record<string, string> = {
  function: "function", class: "class", constant: "constant", variable: "variable", keyword: "keyword",
};

const parsingWordNames = new Set([...definitionWords, ...bodyWords].map(([w]) => w));

/// The words of Factor's common vocabularies.
export const vocabularyCompletions: Completion[] = vocabularyWords
  .filter(([name]) => !parsingWordNames.has(name))
  .map(([label, effect, vocab, kind]) => ({
    label,
    type: kinds[kind] ?? "function",
    detail: effect || undefined,
    info: vocab,
  }));

/// The vocabularies offered after `USING:`, `USE:` and the like.
export const vocabularyNames = [
  ...new Set([
    ...vocabularyWords.map(([, , vocab]) => vocab),
    "accessors", "locals", "fry", "literals", "typed", "macros", "memoize", "math.ranges",
    "math.bits", "math.matrices", "math.intervals", "math.text.english", "dlists", "deques",
    "heaps", "lists", "lists.lazy", "random", "calendar", "calendar.format", "io.files",
    "io.encodings.utf8", "io.streams.string", "prettyprint", "combinators.smart",
    "combinators.random", "sequences.deep", "sequences.product", "sequences.generalizations",
    "splitting.monotonic", "strings.parser", "generalizations", "interpolate", "pair-rocket",
    "qw", "inverse", "classes", "classes.tuple", "words", "vocabs", "threads", "destructors",
    "disjoint-sets", "bit-arrays", "byte-arrays", "unicode.case", "unicode.categories",
    "arrays.shaped", "assocs.extras", "math.extras", "math.vectors.simd", "sbufs", "syntax",
  ]),
].sort();

const vocabularyOptions: Completion[] = vocabularyNames.map((label) => ({ label, type: "namespace" }));

const topOptions: Completion[] = [
  ...definitionWords.map(([label, detail]) => ({ label, detail, type: "keyword" })),
  ...topSnippets,
];

const bodyOptions: Completion[] = [
  ...bodyWords.map(([label, detail]) => ({ label, detail, type: "keyword" })),
  ...bodySnippets.map((s) => ({ ...s, boost: -1 })),
  ...vocabularyCompletions,
];

// The word being typed, or the cursor position when completion was asked for.
function wordBefore(context: CompletionContext) {
  const word = context.matchBefore(/[^\s"]+/);
  if (word) return word.from;
  return context.explicit ? context.pos : null;
}

/// Completes parsing words, snippets and the words of Factor's common
/// vocabularies. After `USING:` and the like it offers vocabulary names.
export const builtinCompletionSource: CompletionSource = (context): CompletionResult | null => {
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  const from = wordBefore(context);
  if (from == null) return null;
  if (ancestor(inner, vocabNodes)) return { from, options: vocabularyOptions, validFor: wordPattern };
  if (ancestor(inner, dontComplete)) return null;
  const options = isTopLevel(inner) ? topOptions.concat(bodyOptions) : bodyOptions;
  return { from, options, validFor: wordPattern };
};

const vocabNodes = new Set(["UsingDeclaration", "VocabDeclaration", "VocabName"]);

// Definitions are offered outside quotations, arrays and definition bodies.
const bodyNodes = new Set(["Body", "Quotation", "Fry", "Lambda", "Let", "Literal", "Array", "SlotSpec"]);

function isTopLevel(node: SyntaxNode) {
  return !ancestor(node, bodyNodes);
}

// Local names: the inputs of a `::` definition, the names of a `[| |`
// quotation, and the names bound by `:>` earlier in the same quotation.
const localsHeads = new Set(["LocalsDefinition", "LocalsMethodDefinition"]);
const containers = new Set(["Body", "Quotation", "Fry", "Lambda", "Let", "Literal"]);

type Add = (label: string, type: string) => void;

function text(state: EditorState, node: SyntaxNode) {
  return state.sliceDoc(node.from, node.to);
}

// A local named `n!` can be changed with `n!` and read with `n`.
function addLocal(name: string, add: Add) {
  if (!name || name.startsWith("..")) return;
  if (name.endsWith("!") && name.length > 1) {
    add(name.slice(0, -1), "variable");
    add(name, "function");
  } else {
    add(name, "variable");
  }
}

function effectInputs(state: EditorState, effect: SyntaxNode, add: Add) {
  for (let child = effect.firstChild; child; child = child.nextSibling) {
    if (child.name == "--") break;
    if (child.name == "EffectName") addLocal(text(state, child), add);
    else if (child.name == "TypedEffect") {
      const label = child.getChild("EffectLabel");
      if (label) addLocal(text(state, label).replace(/:$/, ""), add);
    }
  }
}

function localNames(state: EditorState, inner: SyntaxNode, pos: number, add: Add) {
  for (let node: SyntaxNode | null = inner; node; node = node.parent) {
    if (containers.has(node.name)) {
      for (let child = node.firstChild; child && child.to <= pos; child = child.nextSibling) {
        if (child.name == "LocalBinding") {
          for (const name of child.getChildren("LocalName")) addLocal(text(state, name), add);
        }
      }
    }
    if (node.name == "Body" && node.parent && localsHeads.has(node.parent.name)) {
      const effect = node.parent.getChild("StackEffect");
      if (effect) effectInputs(state, effect, add);
    }
    if (node.name == "Lambda") {
      const bar = node.getChild("|");
      if (bar && bar.to <= pos) {
        for (const name of node.getChildren("LocalName")) addLocal(text(state, name), add);
      }
    }
  }
}

const accessorsOf = (slot: string) => [`${slot}>>`, `>>${slot}`, `change-${slot}`];

function slotNames(definition: SyntaxNode) {
  const slots: SyntaxNode[] = [];
  for (let child = definition.firstChild; child; child = child.nextSibling) {
    if (child.name == "SlotName") slots.push(child);
    else if (child.name == "SlotSpec") {
      const name = child.getChild("SlotName");
      if (name) slots.push(name);
    }
  }
  return slots;
}

const definitionTypes: Record<string, string> = {
  WordDefinition: "function", LocalsDefinition: "function", SyntaxDefinition: "keyword",
  GenericDeclaration: "function", AliasDefinition: "function", ConstructorDefinition: "function",
  ConstantDefinition: "constant", SymbolDeclaration: "variable", SymbolsDeclaration: "variable",
  InitializedSymbol: "variable", RenameDeclaration: "function",
};

const classDefinitions = new Set([
  "TupleDefinition", "ErrorDefinition", "ClassDeclaration", "UnionDefinition", "PredicateDefinition",
]);

// The words defined at the top level of the file. A class also defines a
// predicate, such as `point?`, and a slot defines accessors, such as `x>>`.
function definedNames(state: EditorState, add: Add) {
  const program = syntaxTree(state).topNode;
  for (let def = program.firstChild; def; def = def.nextSibling) {
    const type = definitionTypes[def.name];
    if (type) {
      for (const name of def.getChildren("DefName")) add(text(state, name), type);
    } else if (classDefinitions.has(def.name)) {
      for (const name of def.getChildren("TypeName")) {
        const label = text(state, name);
        add(label, def.name == "ErrorDefinition" ? "function" : "class");
        add(label + "?", "function");
      }
      for (const slot of slotNames(def)) {
        for (const accessor of accessorsOf(text(state, slot))) add(accessor, "property");
      }
    }
  }
}

/// Completes the words defined in the file and the local names in scope at
/// the cursor.
export const localCompletionSource: CompletionSource = (context): CompletionResult | null => {
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (ancestor(inner, dontComplete) || ancestor(inner, vocabNodes)) return null;
  const from = wordBefore(context);
  if (from == null) return null;
  const seen = new Set<string>();
  const options: Completion[] = [];
  const add: Add = (label, type) => {
    if (seen.has(label)) return;
    seen.add(label);
    options.push({ label, type });
  };
  localNames(context.state, inner, context.pos, add);
  definedNames(context.state, add);
  return { from, options, validFor: wordPattern };
};
