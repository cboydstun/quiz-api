import { ES } from "./es";
import type { Locale } from "./locale";
import { ZH } from "./zh";

export type Message = keyof typeof ES;
/** English needs none: the messages are English. */
export const DICTIONARIES: Record<
  Exclude<Locale, "en">,
  Record<Message, string>
> = { es: ES, zh: ZH };

export type Vars = Record<string, string | number>;

const fill = (text: string, vars: Vars) =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    String(vars[name] ?? whole),
  );

export type Translate = (message: Message, vars?: Vars) => string;

export function translator(locale: Locale): Translate {
  return (message, vars = {}) =>
    fill(locale === "en" ? message : DICTIONARIES[locale][message], vars);
}

/** For names that come from the database. An unknown one stays in English. */
export function translateName(name: string, locale: Locale): string {
  return locale !== "en" && Object.hasOwn(ES, name)
    ? DICTIONARIES[locale][name as Message]
    : name;
}
