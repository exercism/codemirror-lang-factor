// Factor splits its source at whitespace, and every piece is a word. This
// tokenizer reads one piece and decides what kind of word it is:
//
//   2dup     Word (it only starts with a digit)
//   -1/2     Number
//   USING:   ColonWord
//   H{       BraceWord
//   R/ \d+/  Regexp (the regexp can hold spaces)
//   [[ a ]]  RawString
//
// A `"` ends a word, so `SBUF"text"` is the word `SBUF` and then a string. A
// `!` on its own starts a comment, which the grammar's tokens read.
import { ExternalTokenizer, InputStream } from "@lezer/lr";
import {
  Word, Number, ColonWord, BraceWord, Regexp, RawString, RawWord,
} from "./syntax.grammar.terms";

const space = (ch: number) => ch == 32 || (ch >= 9 && ch <= 13) || ch == -1;
const quote = 34, bang = 33, hash = 35, slash = 47, backslash = 92;

const number = /^[+-]?(\d[\d_,]*(\.[\d_]*)?([eE][+-]?\d+)?(\/\d+)?|\.\d+([eE][+-]?\d+)?|0x[\da-fA-F_]+(\.[\da-fA-F_]*)?(p[+-]?\d+)?|0b[01_]+|0o[0-7_]+|\d+\+\d+\/\d+)$/;

function read(input: InputStream) {
  let text = "";
  for (let ch = input.next; !space(ch) && ch != quote; ch = input.advance())
    text += String.fromCharCode(ch);
  return text;
}

// Reads up to and past the `close` text, or to the end of the file.
function readUntil(input: InputStream, close: string) {
  for (;;) {
    if (input.next == -1) return;
    let i = 0;
    while (i < close.length && input.peek(i) == close.charCodeAt(i)) i++;
    if (i == close.length) {
      input.advance(close.length);
      return;
    }
    input.advance();
  }
}

export const words = new ExternalTokenizer((input, stack) => {
  const first = input.next;
  if (space(first)) return;
  // After `CHAR:`, `\` and `POSTPONE:`, the next piece is read as it is, so
  // `CHAR: "` is a character and `\ [` is the word `[`.
  if (stack.canShift(RawWord)) {
    for (let ch = input.next; !space(ch); ch = input.advance()) {}
    input.acceptToken(RawWord);
    return;
  }
  if (first == quote) return;
  if ((first == bang && space(input.peek(1))) ||
      (first == hash && input.peek(1) == bang && space(input.peek(2)))) return;

  const text = read(input);
  if (text == "R/" && input.next != quote) {
    // `R/ \$\d+/i`: the regexp runs to the next unescaped `/`, and its flags
    // follow.
    for (let ch = input.next; ch != -1; ch = input.advance()) {
      if (ch == backslash) input.advance();
      else if (ch == slash) break;
    }
    if (input.next == slash) input.advance();
    while (/[a-z]/.test(String.fromCharCode(input.next))) input.advance();
    input.acceptToken(Regexp);
    return;
  }
  const raw = /^\[(=*)\[$/.exec(text);
  if (raw) {
    readUntil(input, "]" + raw[1] + "]");
    input.acceptToken(RawString);
    return;
  }
  if (number.test(text)) input.acceptToken(Number);
  else if (text.endsWith(":")) input.acceptToken(ColonWord);
  else if (text.endsWith("{")) input.acceptToken(BraceWord);
  else input.acceptToken(Word);
});
