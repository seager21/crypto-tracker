const express = require('express');
const { fetchCryptoNews, normalizeNewsArticle } = require('../services/newsApi');

const router = express.Router();

function fallbackPayload() {
  const fallbackNews = [
    {
      id: 'fallback-1',
      title: 'Crypto Market Update - Stay Informed',
      description:
        'Stay updated with the latest cryptocurrency market trends, analysis, and breaking news from the digital asset space.',
      url: 'https://example.com/crypto-news',
      imageUrl: 'https://via.placeholder.com/300x200?text=Crypto+Update',
      source: 'CryptoTracker',
      publishedAt: new Date().toISOString(),
      tags: ['Market', 'Analysis', 'Update'],
      isMock: true,
    },
  ].map((article) => normalizeNewsArticle(article, { isMock: true }));

  return {
    success: true,
    results: fallbackNews,
    isMock: true,
    source: 'fallback',
    message: 'Using fallback news data due to API unavailability',
  };
}

// Route to get crypto news from NewsData.io
router.get('/', async (req, res) => {
  try {
    const { limit = 12, language = 'en', region = 'global' } = req.query;

    const newsPayload = await fetchCryptoNews({
      limit: parseInt(limit, 10),
      language,
      region,
    });

    const articles = Array.isArray(newsPayload?.articles) ? newsPayload.articles : [];
    const isMock = Boolean(newsPayload?.isMock) || articles.some((article) => article.isMock);

    res.json({
      success: true,
      results: articles,
      isMock,
      source: isMock ? 'fallback' : 'newsdata.io',
    });
  } catch (error) {
    console.error('Error in news route:', error.message);
    res.json(fallbackPayload());
  }
});

module.exports = router;
