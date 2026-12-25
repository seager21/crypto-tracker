import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocalization } from '../context/LocalizationContext';
import { apiUrl } from '../utils/apiBase';

export function normalizeClientArticle(article = {}) {
  return {
    ...article,
    id: article.id || article.article_id,
    title: article.title || 'No Title',
    url: article.url || article.link || '',
    imageUrl: article.imageUrl || article.image_url || article.imageurl || null,
    source: article.source || article.source_name || article.source_id || 'News',
    publishedAt: article.publishedAt || article.pubDate || article.published_on || null,
    description: article.description || article.body || article.content || '',
    tags: Array.isArray(article.tags)
      ? article.tags
      : Array.isArray(article.keywords)
        ? article.keywords
        : [],
    isMock: Boolean(article.isMock),
  };
}

const CryptoNewsCarousel = () => {
  const [news, setNews] = useState([]);
  const [usingMockNews, setUsingMockNews] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState(null);
  const abortRef = useRef(null);

  // Number of slides to show at once based on screen size
  const [slidesPerView, setSlidesPerView] = useState(3);

  // Memoize slide navigation functions with useCallback
  const handlePrevSlide = useCallback(() => {
    setCurrentSlide((prev) => Math.max(prev - 1, 0));
  }, []);

  const handleNextSlide = useCallback(() => {
    setCurrentSlide((prev) => Math.min(prev + 1, Math.ceil(news.length / slidesPerView) - 1));
  }, [news.length, slidesPerView]);

  const openModal = useCallback((article) => {
    setSelectedArticle(article);
    setModalOpen(true);
    document.body.style.overflow = 'hidden'; // Prevent scrolling when modal is open
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setSelectedArticle(null);
    document.body.style.overflow = 'auto'; // Re-enable scrolling
  }, []);

  // Import localization hook
  const { settings } = useLocalization();
  const { t } = useTranslation();

  const fetchNews = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setLoading(true);
      setError(null);

      // Use language and region from settings
      const language = settings.language;
      const region = settings.newsRegion;

      const response = await fetch(
        apiUrl(
          `/api/news?limit=10&language=${encodeURIComponent(language)}&region=${encodeURIComponent(region)}`
        ),
        { signal: controller.signal }
      );

      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = await response.json();
      if (controller.signal.aborted) return;
      const articles = Array.isArray(data.results) ? data.results.map(normalizeClientArticle) : [];

      setNews(articles);
      setUsingMockNews(Boolean(data.isMock) || articles.some((article) => article.isMock));
      setCurrentSlide(0);

      if (articles.length === 0) {
        console.warn('News API returned no results or invalid format');
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        return;
      }
      console.error('Failed to fetch news:', err);
      setError('Failed to load news. Please try again later.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [settings.language, settings.newsRegion]);

  useEffect(() => {
    // Adjust slides per view based on window width
    const handleResize = () => {
      if (window.innerWidth < 640) {
        setSlidesPerView(1);
      } else if (window.innerWidth < 1024) {
        setSlidesPerView(2);
      } else {
        setSlidesPerView(3);
      }
    };

    // Initial setup
    handleResize();

    // Add resize listener
    window.addEventListener('resize', handleResize);

    // Cleanup
    return () => window.removeEventListener('resize', handleResize);
  }, [settings.language, settings.newsRegion]);

  useEffect(() => {
    fetchNews();
    return () => abortRef.current?.abort();
  }, [fetchNews]);

  // Handle keyboard accessibility
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (modalOpen) {
        // Handle modal keyboard controls
        if (e.key === 'Escape') {
          closeModal();
        }
      } else {
        // Handle carousel keyboard controls
        if (e.key === 'ArrowLeft') {
          handlePrevSlide();
        } else if (e.key === 'ArrowRight') {
          handleNextSlide();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, handlePrevSlide, handleNextSlide, closeModal]);

  // Format dates consistently with timezone support
  const formatDate = useCallback(
    (dateString) => {
      if (!dateString) return '';

      // Handle ISO strings, other date strings, and UNIX timestamps
      const date =
        typeof dateString === 'number'
          ? new Date(dateString < 1e12 ? dateString * 1000 : dateString)
          : new Date(dateString);

      if (Number.isNaN(date.getTime())) {
        return '';
      }

      // Use the user's preferred timezone and language
      return new Intl.DateTimeFormat(settings.language, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone: settings.timezone,
      }).format(date);
    },
    [settings.language, settings.timezone]
  );

  // Calculate visible news items
  const visibleNews = news.slice(
    currentSlide * slidesPerView,
    currentSlide * slidesPerView + slidesPerView
  );
  if (loading) {
    return (
      <div className="card flex items-center justify-center p-8">
        <div className="animate-pulse flex space-x-2">
          <div className="w-3 h-3 bg-crypto-blue rounded-full"></div>
          <div className="w-3 h-3 bg-crypto-blue rounded-full"></div>
          <div className="w-3 h-3 bg-crypto-blue rounded-full"></div>
        </div>
        <span className="ml-3 text-gray-400">{t('app.loadingText')}</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card p-6">
        <div className="text-red-500 flex items-center justify-center">
          <svg className="w-6 h-6 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          {error}
        </div>
      </div>
    );
  }

  if (news.length === 0) {
    return (
      <div className="card p-6">
        <div className="text-gray-500 flex flex-col items-center justify-center">
          <svg className="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z"
            />
          </svg>
          <p>{t('news.noNewsAvailable')}</p>
          <button
            className="mt-4 bg-crypto-blue hover:bg-blue-700 text-white px-4 py-2 rounded"
            onClick={fetchNews}
          >
            {t('app.refresh')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <h2 className="text-xl font-bold text-white">{t('news.latestNews')}</h2>
          {usingMockNews && (
            <span className="inline-flex items-center self-start text-xs bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-1 rounded">
              {t('news.mockNotice')}
            </span>
          )}
        </div>

        {/* News Carousel */}
        <div className="relative">
          {/* Navigation Buttons */}
          <button
            className={`absolute left-0 top-1/2 transform -translate-y-1/2 z-10 bg-crypto-dark/80 rounded-full p-2 ${currentSlide === 0 ? 'opacity-50 cursor-not-allowed' : 'hover:bg-crypto-blue/20'}`}
            onClick={handlePrevSlide}
            disabled={currentSlide === 0}
            aria-label="Previous news articles"
          >
            <ArrowLeft className="w-5 h-5 text-white" aria-hidden="true" />
          </button>

          <button
            className={`absolute right-0 top-1/2 transform -translate-y-1/2 z-10 bg-crypto-dark/80 rounded-full p-2 ${currentSlide >= Math.ceil(news.length / slidesPerView) - 1 ? 'opacity-50 cursor-not-allowed' : 'hover:bg-crypto-blue/20'}`}
            onClick={handleNextSlide}
            disabled={currentSlide >= Math.ceil(news.length / slidesPerView) - 1}
            aria-label="Next news articles"
          >
            <ArrowRight className="w-5 h-5 text-white" aria-hidden="true" />
          </button>

          {/* News Items */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleNews.map((article) => (
              <div
                key={article.id || `article-${Math.random()}`}
                className="bg-crypto-dark border border-gray-800 rounded-lg overflow-hidden hover:shadow-lg transition duration-300 hover:border-crypto-blue cursor-pointer"
                onClick={() => openModal(article)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openModal(article);
                  }
                }}
                tabIndex="0"
                role="article"
                aria-label={`${article.title} - Click to read more`}
              >
                {article.imageUrl ? (
                  <div className="w-full h-40 overflow-hidden">
                    <img
                      src={article.imageUrl}
                      alt={article.title || 'Cryptocurrency news image'}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.target.src =
                          'https://via.placeholder.com/800x400?text=Cryptocurrency+News';
                      }}
                    />
                  </div>
                ) : (
                  <div className="w-full h-40 bg-crypto-darker flex items-center justify-center">
                    <span className="text-xs text-gray-400">{t('news.noImageAvailable')}</span>
                  </div>
                )}

                <div className="p-4">
                  <div className="flex items-center mb-2">
                    <span className="text-xs text-gray-400">{formatDate(article.publishedAt)}</span>
                    <span className="ml-auto text-xs bg-crypto-blue/30 text-crypto-blue px-2 py-1 rounded font-medium">
                      {article.source || 'News'}
                    </span>
                  </div>

                  <h3 className="text-lg font-semibold text-white mb-2 line-clamp-2">
                    {article.title}
                  </h3>

                  <p className="text-gray-300 text-sm mb-3 line-clamp-3">
                    {article.description || 'Click to read more about this story...'}
                  </p>

                  <div className="flex justify-end">
                    <span className="text-crypto-blue font-medium text-xs flex items-center">
                      {t('news.readMore')}
                      <ExternalLink className="w-3 h-3 ml-1" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Dots */}
          <div
            className="flex justify-center mt-6"
            role="tablist"
            aria-label="News carousel navigation"
          >
            {Array.from({ length: Math.ceil(news.length / slidesPerView) }).map((_, index) => (
              <button
                key={index}
                onClick={() => setCurrentSlide(index)}
                className={`w-2 h-2 rounded-full mx-1 ${
                  currentSlide === index ? 'bg-crypto-blue' : 'bg-gray-700'
                }`}
                aria-label={`Go to slide ${index + 1}`}
                aria-selected={currentSlide === index}
                role="tab"
              />
            ))}
          </div>
        </div>
      </div>

      {/* News Article Modal */}
      {modalOpen && selectedArticle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="article-modal-title"
        >
          <div className="bg-crypto-darker border border-gray-800 rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-crypto-darker border-b border-gray-800 p-4 flex justify-between items-center">
              <h3 id="article-modal-title" className="text-xl font-bold text-white">
                {selectedArticle.title}
              </h3>
              <button
                onClick={closeModal}
                className="text-gray-400 hover:text-white"
                aria-label="Close article"
              >
                <X className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>

            {selectedArticle.imageUrl && (
              <div className="w-full h-64 md:h-80 overflow-hidden">
                <img
                  src={selectedArticle.imageUrl}
                  alt={selectedArticle.title}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.src = 'https://via.placeholder.com/800x400?text=Cryptocurrency+News';
                  }}
                />
              </div>
            )}

            <div className="p-6">
              <div className="flex items-center mb-4">
                <span className="text-sm text-gray-400">
                  {formatDate(selectedArticle.publishedAt)}
                </span>
                <span className="mx-2 text-gray-600">•</span>
                <span className="text-sm bg-crypto-blue/20 text-crypto-blue px-2 py-1 rounded">
                  {selectedArticle.source || 'News Source'}
                </span>
              </div>

              <div className="prose prose-invert max-w-none">
                <p className="text-gray-300 mb-6">
                  {selectedArticle.description || 'No content available for this article.'}
                </p>
              </div>

              {selectedArticle.tags?.length > 0 && (
                <div className="mt-6">
                  <h4 className="text-sm text-gray-400 mb-2">Topics:</h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedArticle.tags.slice(0, 5).map((keyword, idx) => (
                      <span
                        key={idx}
                        className="text-xs bg-crypto-dark text-gray-400 px-3 py-1 rounded-full"
                      >
                        {keyword}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedArticle.url && (
                <div className="mt-8">
                  <a
                    href={selectedArticle.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center bg-crypto-blue hover:bg-blue-700 text-white px-4 py-3 rounded-md transition duration-300"
                  >
                    Visit Original Article
                    <ExternalLink className="w-4 h-4 ml-2" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CryptoNewsCarousel;
