/**
 * Lightweight bilingual i18n helper (English & Traditional Chinese zh-HK).
 */

import en from './en.js';
import zhHK from './zh-HK.js';

const DICTS = {
  en,
  'zh-HK': zhHK,
};

let currentLang = 'en';

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  if (DICTS[lang]) {
    currentLang = lang;
  }
  return currentLang;
}

/**
 * Translate a dot-separated key with optional `{param}` interpolation.
 */
export function t(key, params = {}, lang = currentLang) {
  const dict = DICTS[lang] || DICTS.en;
  const parts = key.split('.');
  let value = dict;
  for (const part of parts) {
    if (value && typeof value === 'object' && part in value) {
      value = value[part];
    } else {
      value = null;
      break;
    }
  }
  if (typeof value !== 'string') {
    return key;
  }
  return value.replace(/\{(\w+)\}/g, (_, name) =>
    params[name] !== undefined ? String(params[name]) : `{${name}}`
  );
}

/**
 * Localized hand type name (e.g. "Full House" / "夫佬（葫蘆）").
 */
export function handTypeName(type, lang = currentLang) {
  return t(`hands.${type}`, {}, lang);
}

/**
 * Localized player display name.
 */
export function playerName(playerOrId, lang = currentLang) {
  const map = ['players.human', 'players.east', 'players.north', 'players.west'];
  const id = typeof playerOrId === 'number' ? playerOrId : playerOrId.id;
  return t(map[id] || 'players.human', {}, lang);
}
