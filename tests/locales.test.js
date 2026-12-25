const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const LOCALES_DIR = path.join(__dirname, '../frontend/public/locales');
const REQUIRED_LOCALES = ['de', 'en', 'es', 'fr', 'it', 'ja', 'ko', 'pt', 'ru', 'zh'];

describe('locale JSON files', () => {
  it('parses all 10 locale files and includes required news keys', () => {
    expect(REQUIRED_LOCALES).toHaveLength(10);

    for (const locale of REQUIRED_LOCALES) {
      const filePath = path.join(LOCALES_DIR, locale, 'translation.json');
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);

      expect(parsed.news).toBeTruthy();
      expect(typeof parsed.news.noImageAvailable).toBe('string');
      expect(parsed.news.noImageAvailable.length).toBeGreaterThan(0);
      expect(typeof parsed.news.mockNotice).toBe('string');
      expect(parsed.news.mockNotice.length).toBeGreaterThan(0);
    }
  });

  it('passes the locale validation script used by CI', () => {
    const result = spawnSync(process.execPath, [path.join(__dirname, '../scripts/validate-locales.js')], {
      encoding: 'utf8',
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('All locale JSON valid');
  });
});
