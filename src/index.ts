import { LanguageSupport } from "@codemirror/language";
import { factorLanguage } from "./language";
import { builtinCompletionSource, localCompletionSource } from "./complete";

export { factorLanguage, builtinCompletionSource, localCompletionSource };
export { vocabularyCompletions, vocabularyNames, definitionWords, bodyWords } from "./complete";
export { vocabularyWords } from "./vocabulary";

/// Factor language support, with completion for parsing words, snippets, the
/// words of Factor's common vocabularies, and the words and locals defined in
/// the file.
export function factor() {
  return new LanguageSupport(factorLanguage, [
    factorLanguage.data.of({ autocomplete: builtinCompletionSource }),
    factorLanguage.data.of({ autocomplete: localCompletionSource }),
  ]);
}
