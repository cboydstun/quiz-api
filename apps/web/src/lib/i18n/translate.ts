import { ES } from "./es";
import type { Locale } from "./locale";

export type Message = keyof typeof ES;
export type Vars = Record<string, string | number>;

const fill = (text: string, vars: Vars) =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    String(vars[name] ?? whole),
  );

export type Translate = (message: Message, vars?: Vars) => string;

export function translator(locale: Locale): Translate {
  return (message, vars = {}) =>
    fill(locale === "es" ? ES[message] : message, vars);
}

/** For names that come from the database. An unknown one stays in English. */
export function translateName(name: string, locale: Locale): string {
  return locale === "es" && Object.hasOwn(ES, name)
    ? ES[name as Message]
    : name;
}
