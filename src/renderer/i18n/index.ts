import { ref } from 'vue';
import { MESSAGES, shortcutGroupKey, type MessageParams } from './de';
import { EN } from './en';
import { ES } from './es';
import { FR } from './fr';
import { PT } from './pt';

export type Locale = 'de' | 'en' | 'es' | 'fr' | 'pt';
export type { MessageParams };

/** The active UI language. Templates call `t()` while rendering, so changing it re-renders every translated text. */
export const locale = ref<Locale>('de');
export function setLocale(next: Locale): void { locale.value = next; }

const INTL: Readonly<Record<Locale, string>> = { de: 'de-DE', en: 'en-US', es: 'es-ES', fr: 'fr-FR', pt: 'pt-BR' };
/** The translations of every language but German (the source language); a text without one falls back to English. */
const CATALOGS: Readonly<Record<Exclude<Locale, 'de'>, Readonly<Record<string, string>>>> = { en: EN, es: ES, fr: FR, pt: PT };

/** `de-DE` / `en-US` / `es-ES` / `fr-FR` / `pt-BR`: the Intl locale for dates, relative times and sorting. */
export function intlLocale(): string { return INTL[locale.value]; }

/** The text of a key or German source text in the active language; `undefined` in German or when nothing is known. */
function translated(key: string, german: string): string | undefined {
  if (locale.value === 'de') return undefined;
  const catalog = CATALOGS[locale.value];
  return catalog[key] ?? catalog[german] ?? EN[key] ?? EN[german];
}

/**
 * Translates a message. The key is either a catalog id (`file.save`) or the German source text itself
 * (`Schließen`), so unknown text stays readable. German is the source language; `en.ts`, `es.ts`, `fr.ts` and `pt.ts` map both id and
 * German text to their language, and a text missing there is shown in English. Placeholders use `{name}`.
 */
export function t(key: string, params?: MessageParams): string {
  const german = (MESSAGES as Readonly<Record<string, string>>)[key] ?? key;
  const text = translated(key, german) ?? german;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match: string, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

let patterns: Array<{ regex: RegExp; names: string[]; german: string }> | null = null;
function messagePatterns(): Array<{ regex: RegExp; names: string[]; german: string }> {
  // Longest literal text first, so `{name} ist ungültig.` wins over placeholder-only templates like `{a} {b}`.
  const literal = (key: string): number => key.replace(/\{\w+\}/g, '').length;
  patterns ??= Object.keys(EN).filter((key) => /\{\w+\}/.test(key) && literal(key) >= 4).sort((a, b) => literal(b) - literal(a)).map((german) => {
    const names: string[] = [];
    const source = german.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (_match, name: string) => { names.push(name); return '(.+?)'; });
    return { regex: new RegExp(`^${source}$`, 's'), names, german };
  });
  return patterns;
}

/**
 * Translates a finished German message that arrives from outside the renderer (main process, validators) and
 * may already contain its parameters. Exact texts are looked up directly; texts with parameters are matched
 * against the `{name}` templates in en.ts. Unknown text is returned unchanged.
 */
const MAX_TM_CACHE_ENTRIES = 512;
const MAX_TM_RECURSION_DEPTH = 4;
const tmCache = new Map<string, string>();

function tmInternal(message: string, depth: number): string {
  const activeLocale = locale.value;
  if (activeLocale === 'de' || message === '') return message;
  const exact = translated(message, message);
  if (exact !== undefined) return exact;
  if (depth >= MAX_TM_RECURSION_DEPTH) return message;

  const cacheKey = `${activeLocale}\u0000${message}`;
  const cached = tmCache.get(cacheKey);
  if (cached !== undefined) {
    tmCache.delete(cacheKey);
    tmCache.set(cacheKey, cached);
    return cached;
  }

  let resolved = message;
  for (const { regex, names, german } of messagePatterns()) {
    const match = regex.exec(message);
    if (match) {
      resolved = t(german, Object.fromEntries(names.map((name, index) => [name, tmInternal(match[index + 1] ?? '', depth + 1)])));
      break;
    }
  }
  if (tmCache.size >= MAX_TM_CACHE_ENTRIES) {
    const oldest = tmCache.keys().next().value;
    if (oldest !== undefined) tmCache.delete(oldest);
  }
  tmCache.set(cacheKey, resolved);
  return resolved;
}

export function tm(message: string): string {
  return tmInternal(message, 0);
}

/** Plural by count with German source texts: `tn(n, '{count} Seite', '{count} Seiten')`; `{count}` is filled in. */
export function tn(count: number, one: string, other: string, params?: MessageParams): string {
  return t(count === 1 ? one : other, { ...params, count });
}

/** Picks `<base>.one` or `<base>.other` and fills `{count}`. */
export function tCount(base: string, count: number): string {
  return t(`${base}.${count === 1 ? 'one' : 'other'}`, { count });
}

export function shortcutGroupTitle(group: string): string { return t(shortcutGroupKey(group)); }

/**
 * Marks a German source text that is translated later, where it is displayed (`t(item.label)`). It returns the
 * text unchanged; the i18n coverage test collects these markers like `t()` calls.
 */
export const L = (text: string): string => text;
