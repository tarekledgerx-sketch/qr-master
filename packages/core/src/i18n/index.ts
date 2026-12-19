import type { Locale } from '@qrmaster/types';
import { en, type Dictionary, type MessageKey } from './en';
import { ar } from './ar';

export type { Dictionary, MessageKey };
export { en, ar };

export const SUPPORTED_LOCALES: Locale[] = ['en', 'ar'];
export const DEFAULT_LOCALE: Locale = 'en';

const DICTIONARIES: Record<Locale, Dictionary> = { en, ar };

/** Text direction for a locale. Arabic is right-to-left. */
export function getDirection(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'ar';
}

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale] ?? DICTIONARIES[DEFAULT_LOCALE];
}

/** Replaces `{name}` placeholders in a translated template. */
export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match,
  );
}

/** Translate a key with optional interpolation. Falls back to English, then the key. */
export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const dict = getDictionary(locale);
  const value = dict[key] ?? en[key] ?? key;
  return interpolate(value, params);
}

export function createTranslator(locale: Locale) {
  return (key: MessageKey, params?: Record<string, string | number>) => translate(locale, key, params);
}

export type Translator = ReturnType<typeof createTranslator>;

/** Locale-aware `dir` attribute for the <html> element. */
export function htmlLang(locale: Locale): string {
  return locale === 'ar' ? 'ar' : 'en';
}
