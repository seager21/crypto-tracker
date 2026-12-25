const { normalizeNewsArticle, fetchCryptoNews } = require('../api/services/newsApi');
const newsRoutes = require('../api/routes/news');
const express = require('express');
const http = require('http');

const CANONICAL_FIELDS = [
  'id',
  'title',
  'url',
  'imageUrl',
  'source',
  'publishedAt',
  'description',
  'tags',
  'isMock',
];

function listen(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

describe('news payload normalization', () => {
  const originalMock = process.env.USE_MOCK_NEWS;
  const originalKey = process.env.NEWSDATA_API_KEY;

  beforeAll(() => {
    process.env.USE_MOCK_NEWS = 'true';
  });

  afterAll(() => {
    if (originalMock === undefined) {
      delete process.env.USE_MOCK_NEWS;
    } else {
      process.env.USE_MOCK_NEWS = originalMock;
    }
    if (originalKey === undefined) {
      delete process.env.NEWSDATA_API_KEY;
    } else {
      process.env.NEWSDATA_API_KEY = originalKey;
    }
  });

  it('maps legacy backend fields onto the carousel canonical shape', () => {
    const normalized = normalizeNewsArticle(
      {
        article_id: 'legacy-1',
        title: 'Legacy article',
        link: 'https://example.com/legacy',
        image_url: 'https://example.com/image.png',
        source_id: 'coinDesk',
        pubDate: '2026-01-02T03:04:05.000Z',
        content: 'Legacy body',
        keywords: ['bitcoin'],
      },
      { isMock: false }
    );

    expect(normalized).toMatchObject({
      id: 'legacy-1',
      title: 'Legacy article',
      url: 'https://example.com/legacy',
      imageUrl: 'https://example.com/image.png',
      source: 'coinDesk',
      description: 'Legacy body',
      tags: ['bitcoin'],
      isMock: false,
    });
    expect(normalized.publishedAt).toBe('2026-01-02T03:04:05.000Z');
    CANONICAL_FIELDS.forEach((field) => {
      expect(normalized).toHaveProperty(field);
    });
  });

  it('maps mock fallback fields and sets isMock: true', () => {
    const normalized = normalizeNewsArticle(
      {
        id: 'mock-001',
        title: 'Mock article',
        body: 'Mock body',
        url: 'https://example.com/mock',
        imageurl: 'https://example.com/mock.png',
        source: 'Crypto Daily',
        published_on: 1700000000,
        tags: ['Bitcoin'],
      },
      { isMock: true }
    );

    expect(normalized.isMock).toBe(true);
    expect(normalized.imageUrl).toBe('https://example.com/mock.png');
    expect(normalized.description).toBe('Mock body');
    expect(normalized.publishedAt).toBe(new Date(1700000000 * 1000).toISOString());
  });

  it('returns mock fallback articles from fetchCryptoNews with isMock: true', async () => {
    const payload = await fetchCryptoNews({ limit: 3, language: 'en', region: 'global' });

    expect(payload.isMock).toBe(true);
    expect(payload.articles).toHaveLength(3);
    payload.articles.forEach((article) => {
      CANONICAL_FIELDS.forEach((field) => {
        expect(article).toHaveProperty(field);
      });
      expect(article.isMock).toBe(true);
      expect(article.url).toBeTruthy();
      expect(article.imageUrl).toBeTruthy();
    });
  });

  it('exposes the canonical carousel payload on GET /api/news', async () => {
    const app = express();
    app.use('/api/news', newsRoutes);
    const { server, port } = await listen(app);

    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/news?limit=2&language=en&region=us`);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.isMock).toBe(true);
      expect(Array.isArray(body.results)).toBe(true);
      expect(body.results.length).toBeGreaterThan(0);
      body.results.forEach((article) => {
        CANONICAL_FIELDS.forEach((field) => {
          expect(article).toHaveProperty(field);
        });
        expect(article.isMock).toBe(true);
      });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
