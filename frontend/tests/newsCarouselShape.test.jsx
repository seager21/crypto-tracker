import { describe, expect, it } from 'vitest';
import { normalizeClientArticle } from '../src/components/CryptoNewsCarousel';

describe('carousel news normalization', () => {
  it('maps backend canonical and legacy fields onto the carousel shape', () => {
    const canonical = normalizeClientArticle({
      id: 'a1',
      title: 'Canonical',
      url: 'https://example.com/a1',
      imageUrl: 'https://example.com/a1.png',
      source: 'Crypto Daily',
      publishedAt: '2026-02-03T00:00:00.000Z',
      description: 'Canonical description',
      tags: ['Bitcoin'],
      isMock: true,
    });

    expect(canonical).toMatchObject({
      id: 'a1',
      title: 'Canonical',
      url: 'https://example.com/a1',
      imageUrl: 'https://example.com/a1.png',
      source: 'Crypto Daily',
      publishedAt: '2026-02-03T00:00:00.000Z',
      description: 'Canonical description',
      isMock: true,
    });

    const legacy = normalizeClientArticle({
      article_id: 'legacy',
      title: 'Legacy',
      link: 'https://example.com/legacy',
      image_url: 'https://example.com/legacy.png',
      source_id: 'newsdesk',
      pubDate: '2026-02-04',
      content: 'Legacy content',
    });

    expect(legacy.url).toBe('https://example.com/legacy');
    expect(legacy.imageUrl).toBe('https://example.com/legacy.png');
    expect(legacy.source).toBe('newsdesk');
    expect(legacy.description).toBe('Legacy content');
    expect(legacy.isMock).toBe(false);
  });
});
