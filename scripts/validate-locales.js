#!/usr/bin/env node
/**
 * Validate that every locale translation file parses and includes required keys.
 */
const fs = require('fs');
const path = require('path');

const LOCALES_DIR = path.join(__dirname, '../frontend/public/locales');
const REQUIRED_LOCALES = ['de', 'en', 'es', 'fr', 'it', 'ja', 'ko', 'pt', 'ru', 'zh'];
const REQUIRED_KEYS = ['news.noImageAvailable', 'news.mockNotice'];

function flattenKeys(value, prefix = '') {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return prefix ? [prefix] : [];
  }

  return Object.entries(value).flatMap(([key, nested]) => {
    const nextPrefix = prefix ? `${prefix}.${key}` : key;
    if (nested !== null && typeof nested === 'object' && !Array.isArray(nested)) {
      return flattenKeys(nested, nextPrefix);
    }
    return [nextPrefix];
  });
}

function getByPath(object, dottedKey) {
  return dottedKey.split('.').reduce((current, part) => {
    if (current == null) {
      return undefined;
    }
    return current[part];
  }, object);
}

function main() {
  const errors = [];
  const parsed = {};

  for (const locale of REQUIRED_LOCALES) {
    const filePath = path.join(LOCALES_DIR, locale, 'translation.json');
    if (!fs.existsSync(filePath)) {
      errors.push(`Missing locale file: ${filePath}`);
      continue;
    }

    try {
      parsed[locale] = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (error) {
      errors.push(`Invalid JSON in ${locale}/translation.json: ${error.message}`);
    }
  }

  const english = parsed.en;
  const englishKeys = english ? flattenKeys(english).sort() : [];

  for (const locale of REQUIRED_LOCALES) {
    const data = parsed[locale];
    if (!data) {
      continue;
    }

    for (const key of REQUIRED_KEYS) {
      const value = getByPath(data, key);
      if (typeof value !== 'string' || value.trim() === '') {
        errors.push(`${locale} is missing required key ${key}`);
      }
    }

    if (englishKeys.length > 0) {
      const localeKeys = new Set(flattenKeys(data));
      for (const key of englishKeys) {
        if (!localeKeys.has(key)) {
          errors.push(`${locale} is missing key ${key}`);
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error('Locale validation failed:');
    errors.forEach((error) => console.error(`- ${error}`));
    process.exit(1);
  }

  console.log('All locale JSON valid');
}

main();
