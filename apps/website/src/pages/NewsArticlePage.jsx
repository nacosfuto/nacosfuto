import React, { useState, useEffect } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import Navbar from '../components/Nav/Navbar';
import Footer from '../components/Footer';
import {
  FaArrowLeft,
  FaCalendarAlt,
  FaClock,
  FaUser,
  FaNewspaper,
  FaLink,
  FaCheck
} from 'react-icons/fa';
import { fetchNewsArticleBySlug, fetchNewsArticles } from '@nacos/supabase';
import { useQueryClient, QUERY_KEYS } from '@nacos/state';
import { getCloudinaryAssetUrl } from '@nacos/media';
import { resolveWebsiteSeo, applySeoMetadata } from '@nacos/config/seo';

const NewsArticlePage = () => {
  const { slug: routeSlugParam, id: legacyIdParam } = useParams();
  const activeSlug = routeSlugParam || legacyIdParam || '';
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [article, setArticle] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.body.style.overflow = '';
  }, [activeSlug]);

  useEffect(() => {
    let cancelled = false;

    const loadArticle = async () => {
      if (!activeSlug) {
        setArticle(null);
        setNotFound(true);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setNotFound(false);

      try {
        let decodedTarget = String(activeSlug).trim();
        try {
          decodedTarget = decodeURIComponent(decodedTarget).trim();
        } catch (_) {}

        // Authoritatively load the live article for this slug from Supabase
        const resolved = await fetchNewsArticleBySlug(decodedTarget);
        const cachedList = queryClient.getQueryData(QUERY_KEYS.news('published'));
        if (!Array.isArray(cachedList) || cachedList.length === 0) {
          fetchNewsArticles({ publishedOnly: true })
            .then((list) => {
              if (Array.isArray(list) && list.length > 0) {
                queryClient.setQueryData(QUERY_KEYS.news('published'), list);
              }
            })
            .catch(() => {});
        }

        if (cancelled) return;

        if (resolved) {
          setArticle(resolved);
          setNotFound(false);

          // Canonicalize URL to clean /news/<slug> if accessed via raw ID or /news/article/<slug>
          const canonicalPath = `/news/${encodeURIComponent(resolved.slug)}`;
          if (resolved.slug && location.pathname !== canonicalPath) {
            navigate(canonicalPath, { replace: true });
          }
        } else {
          setArticle(null);
          setNotFound(true);
        }
      } catch (err) {
        if (!cancelled) {
          setArticle(null);
          setNotFound(true);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadArticle();

    // Re-sync if admin edits the article live while reader is viewing it
    const handleLiveNewsUpdate = async () => {
      try {
        const freshList = await fetchNewsArticles({ publishedOnly: true });
        if (Array.isArray(freshList)) {
          queryClient.setQueryData(QUERY_KEYS.news('published'), freshList);
          const lower = String(activeSlug).toLowerCase();
          const match =
            freshList.find((a) => a && String(a.slug || '').toLowerCase() === lower) ||
            freshList.find((a) => a && String(a.id || '').toLowerCase() === lower);
          if (!cancelled && match) {
            setArticle(match);
          }
        }
      } catch (_) {}
    };

    window.addEventListener('nacos_news_updated', handleLiveNewsUpdate);
    window.addEventListener('nacos_website_articles_updated', handleLiveNewsUpdate);

    return () => {
      cancelled = true;
      window.removeEventListener('nacos_news_updated', handleLiveNewsUpdate);
      window.removeEventListener('nacos_website_articles_updated', handleLiveNewsUpdate);
    };
  }, [activeSlug, queryClient]);

  // Apply dynamic SEO & Schema.org NewsArticle metadata for this article URL
  useEffect(() => {
    if (!isLoading) {
      applySeoMetadata(
        resolveWebsiteSeo(location.pathname, {
          article,
          notFound
        })
      );
    }
  }, [location.pathname, article, notFound, isLoading]);

  const handleCopyArticleLink = () => {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
      });
    }
  };

  const coverImage =
    article?.cover_image_url ||
    article?.image ||
    getCloudinaryAssetUrl('research') ||
    'https://res.cloudinary.com/a2mmcttn/image/upload/v1788569339/nacos/gallery/research.jpg';

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#083002] text-black dark:text-white transition-colors duration-200">
      <Navbar />

      <main className="flex-grow flex flex-col">
        {isLoading ? (
          /* Clean Standard Article Page Loading Skeleton (same layout footprint) */
          <div className="w-full flex-grow flex flex-col bg-white dark:bg-[#083002]">
            <div className="h-72 sm:h-96 md:h-[420px] w-full bg-gray-200 dark:bg-[#041801] animate-pulse shrink-0" />
            <div className="p-6 sm:p-10 md:p-12 max-w-4xl w-full mx-auto space-y-5 flex-grow pb-24">
              <div className="h-4 w-48 rounded bg-gray-200 dark:bg-[#041801] animate-pulse" />
              <div className="h-9 w-4/5 rounded bg-gray-200 dark:bg-[#041801] animate-pulse" />
              <div className="h-9 w-3/5 rounded bg-gray-200 dark:bg-[#041801] animate-pulse" />
              <div className="pt-4 border-t border-[#138601]/15 dark:border-white/10 space-y-3">
                <div className="h-4 w-full rounded bg-gray-200 dark:bg-[#041801] animate-pulse" />
                <div className="h-4 w-full rounded bg-gray-200 dark:bg-[#041801] animate-pulse" />
                <div className="h-4 w-5/6 rounded bg-gray-200 dark:bg-[#041801] animate-pulse" />
              </div>
            </div>
          </div>
        ) : notFound || !article ? (
          /* Standalone Article Not Found Page */
          <div className="w-full flex-grow flex flex-col items-center justify-center p-8 py-24 text-center">
            <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-500 mb-4">
              <FaNewspaper className="text-2xl" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-black dark:text-white mb-2">
              Article Not Found
            </h1>
            <p className="text-sm text-gray-600 dark:text-gray-300 max-w-md mb-6">
              The news article you requested could not be found or may have been unpublished.
            </p>
            <Link
              to="/news"
              className="px-6 py-2.5 rounded-xl bg-[#138601] hover:bg-[#0f6c01] text-white font-bold text-sm transition-colors inline-flex items-center gap-2 shadow"
            >
              <FaArrowLeft className="text-xs" />
              <span>Back to All Articles</span>
            </Link>
          </div>
        ) : (
          /* Standalone Article Reader Page (maintains exact visual UI layout) */
          <article className="w-full flex-grow flex flex-col bg-white dark:bg-[#083002]">
            {/* Header Cover Banner */}
            <div className="relative h-72 sm:h-96 md:h-[420px] w-full bg-gray-950 shrink-0">
              <img
                src={coverImage}
                alt={article.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25 pointer-events-none" />
              <div className="absolute bottom-4 left-4 sm:left-8 bg-[#138601] text-white px-3.5 py-1.5 rounded-[var(--radius-control)] text-xs font-semibold shadow-[var(--shadow-xs)]">
                {article.category || 'Department News'}
              </div>
            </div>

            {/* Formal Article Details & Body Content */}
            <div className="p-6 sm:p-10 md:p-12 max-w-4xl w-full mx-auto space-y-5 flex-grow pb-20">
              {/* Top Navigation & Share Permalink Row */}
              <div className="flex items-center justify-between gap-3 flex-wrap pb-2">
                <Link
                  to="/news"
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#138601] dark:text-[#4bd043] hover:underline"
                >
                  <FaArrowLeft className="text-xs" />
                  <span>Back to News &amp; Journal</span>
                </Link>

                <button
                  type="button"
                  onClick={handleCopyArticleLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-green-200 hover:bg-[#138601] hover:text-white dark:hover:bg-[#138601] border border-gray-200 dark:border-[#138601]/30 transition-colors cursor-pointer"
                  title="Copy article link"
                >
                  {copiedLink ? <FaCheck className="text-[11px]" /> : <FaLink className="text-[11px]" />}
                  <span>{copiedLink ? 'Link Copied!' : 'Copy Link'}</span>
                </button>
              </div>

              {/* Metadata Row */}
              <div className="flex items-center gap-4 text-xs sm:text-sm text-black/60 dark:text-green-200/60 flex-wrap">
                <span className="inline-flex items-center gap-1.5">
                  <FaCalendarAlt className="text-[#138601] dark:text-[#4bd043]" />
                  {article.date}
                </span>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-1.5">
                  <FaClock className="text-[#138601] dark:text-[#4bd043]" />
                  {article.readTime || `${article.read_time_minutes || 3} min read`}
                </span>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-1.5">
                  <FaUser className="text-[#138601] dark:text-[#4bd043]" />
                  By {article.author || 'NACOS Press'}
                </span>
              </div>

              {/* Article Title */}
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-black dark:text-white leading-tight">
                {article.title}
              </h1>

              {/* Article Lead & Full Body */}
              <div className="text-base sm:text-lg leading-relaxed text-black/85 dark:text-green-100/85 space-y-4 pt-4 border-t border-[#138601]/15 dark:border-white/10">
                {(article.summary || article.excerpt) &&
                  (article.summary || article.excerpt) !== article.content && (
                    <p className="font-semibold text-black dark:text-white text-base sm:text-lg leading-relaxed">
                      {article.summary || article.excerpt}
                    </p>
                  )}
                <p className="whitespace-pre-line leading-relaxed">
                  {article.content || article.summary || article.excerpt}
                </p>
              </div>

              {/* Bottom Navigation Footer */}
              <div className="pt-8 border-t border-gray-200 dark:border-white/10 flex items-center justify-between flex-wrap gap-3">
                <Link
                  to="/news"
                  className="px-6 py-2.5 rounded-xl bg-[#138601] hover:bg-[#0f6c01] text-white font-bold text-sm transition-colors inline-flex items-center gap-2 shadow"
                >
                  <FaArrowLeft className="text-xs" />
                  <span>All News &amp; Articles</span>
                </Link>

                <button
                  type="button"
                  onClick={handleCopyArticleLink}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gray-100 dark:bg-[#041801] text-gray-700 dark:text-green-200 hover:bg-gray-200 dark:hover:bg-[#062602] border border-gray-200 dark:border-[#138601]/30 transition-colors cursor-pointer"
                >
                  {copiedLink ? <FaCheck className="text-xs" /> : <FaLink className="text-xs" />}
                  <span>{copiedLink ? 'Link Copied' : 'Share Article Link'}</span>
                </button>
              </div>
            </div>
          </article>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default NewsArticlePage;
