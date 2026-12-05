import { en } from './en';
import { zhTW } from './zh-TW';
import type { Language } from '../storage/schema';

const DICTS: Record<Language, unknown> = { en, 'zh-TW': zhTW };

/** Reserved for future: ja, ko, zh-CN, es — add a dictionary file and register it here. */
export const LANGUAGES: { id: Language; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'zh-TW', label: '繁體中文' },
];

function lookup(dict: unknown, key: string): string | undefined {
  let cur: unknown = dict;
  for (const part of key.split('.')) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return typeof cur === 'string' ? cur : undefined;
}

export type TFn = (key: string, params?: Record<string, string | number>) => string;

export function makeT(lang: Language): TFn {
  return (key, params) => {
    let s = lookup(DICTS[lang], key) ?? lookup(DICTS.en, key) ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
}
