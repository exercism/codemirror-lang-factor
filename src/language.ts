// The parser with its highlighting, indentation and folding, and the
// language data.
import { parser } from "./syntax.grammar";
import {
  LRLanguage,
  TreeIndentContext,
  delimitedIndent,
  foldInside,
  foldNodeProp,
  indentNodeProp,
} from "@codemirror/language";
import { SyntaxNode } from "@lezer/common";
import { styleTags, tags as t } from "@lezer/highlight";

/// The nodes for definitions that end with `;`.
export const definitionNodes = [
  "WordDefinition", "LocalsDefinition", "MethodDefinition", "LocalsMethodDefinition",
  "SyntaxDefinition", "TupleDefinition", "ErrorDefinition", "PredicateDefinition",
  "UnionDefinition", "SymbolsDeclaration", "ClassDeclaration", "UsingDeclaration",
  "FromDeclaration",
];

const definitionKeywords = [
  ":", "::", "MACRO:", "MACRO::", "MEMO:", "MEMO::", "IDENTITY-MEMO:", "IDENTITY-MEMO::",
  "TYPED:", "TYPED::", "M:", "M::", "SYNTAX:", "GENERIC:", "GENERIC#:", "HOOK:", "MATH:",
  "TUPLE:", "ERROR:", "CONSTANT:", "SYMBOL:", "SYMBOLS:", "DEFER:", "SLOT:", "SINGLETON:",
  "SINGLETONS:", "MIXIN:", "UNION:", "INTERSECTION:", "PREDICATE:", "INSTANCE:", "ALIAS:", "C:",
  "INITIALIZED-SYMBOL:", "MAIN:",
];

const moduleKeywords = [
  "USING:", "USE:", "UNUSE:", "IN:", "QUALIFIED:", "QUALIFIED-WITH:", "FROM:", "EXCLUDE:",
  "RENAME:", "=>", "<PRIVATE", "PRIVATE>",
];

// Every word in a definition's body is indented one unit from the start of
// the definition, and the closing `;` goes back to the start:
//
//   : greet ( name -- )
//       "Hello, " prepend
//       print ;
function definitionIndent(context: TreeIndentContext) {
  if (/^\s*;/.test(context.textAfter)) return context.baseIndent;
  return context.baseIndent + context.unit;
}

// A definition folds from the end of its header to the end of its body.
function foldDefinition(node: SyntaxNode) {
  const last = node.lastChild;
  if (!last || last.name != ";") return null;
  let header = node.getChild("StackEffect") ?? node.getChild("GenericName") ??
    node.getChild("DefName") ?? node.getChild("TypeName") ?? node.firstChild;
  if (!header || header.to >= last.from) return null;
  return { from: header.to, to: last.from };
}

/// The grammar's parser, with highlighting, indentation and folding.
export const configuredParser = parser.configure({
  props: [
    indentNodeProp.add({
      [definitionNodes.join(" ")]: definitionIndent,
      "Quotation Fry Let Lambda": delimitedIndent({ closing: "]", align: false }),
      "Array WordList SlotSpec": delimitedIndent({ closing: "}", align: false }),
      "StackEffect EffectCall": delimitedIndent({ closing: ")", align: false }),
    }),
    foldNodeProp.add({
      [definitionNodes.join(" ")]: foldDefinition,
      "Quotation Fry Let Lambda Array WordList SlotSpec StackEffect": foldInside,
    }),
    styleTags({
      [definitionKeywords.map((k) => JSON.stringify(k)).join(" ")]: t.definitionKeyword,
      [moduleKeywords.map((k) => JSON.stringify(k)).join(" ")]: t.moduleKeyword,
      '"CHAR:" "POSTPONE:" "\\\\" ":>" "call(" "execute("': t.keyword,
      "inline recursive foldable flushable deprecated": t.modifier,
      ColonWord: t.keyword,
      "DefName/Word DefName/Operator DefName/Boolean": t.definition(t.function(t.variableName)),
      "TypeName/Word": t.definition(t.typeName),
      "ClassName/Word ClassName/Boolean": t.typeName,
      "SlotName/Word": t.definition(t.propertyName),
      "LocalName/Word": t.definition(t.variableName),
      "EffectName/Word EffectName/Operator EffectName/Boolean EffectLabel/ColonWord": t.special(t.variableName),
      "VocabName/Word": t.namespace,
      Word: t.function(t.variableName),
      Operator: t.operator,
      FryPlaceholder: t.special(t.variableName),
      Number: t.number,
      "String RawString": t.string,
      Regexp: t.regexp,
      "Character/RawWord": t.character,
      "Escaped/RawWord": t.atom,
      Boolean: t.bool,
      LineComment: t.lineComment,
      "--": t.separator,
      ";": t.punctuation,
      '"[" "]" "\'[" "[|" "[let" "$["': t.squareBracket,
      '"{" BraceWord "qw{" }': t.brace,
      '( ) "|"': t.paren,
    }),
  ],
});

/// The comment token, brackets and indent trigger.
export const languageData = {
  commentTokens: { line: "!" },
  closeBrackets: { brackets: ["[", "{", "(", '"'] },
  indentOnInput: /^\s*[\]};]$/,
  wordChars: "-?!<>*+/=.~@'#$%^&|:,_",
};

export const factorLanguage = LRLanguage.define({
  name: "factor",
  parser: configuredParser,
  languageData,
});
