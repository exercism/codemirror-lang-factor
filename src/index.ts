import { LanguageSupport } from "@codemirror/language";
import { factorLanguage } from "./language";

export { factorLanguage };

/// Factor language support.
export function factor() {
  return new LanguageSupport(factorLanguage);
}
