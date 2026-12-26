import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import Navbar from '../components/Nav/Navbar';
import Footer from '../components/Footer';
import ScrollToTopLink from '../components/ScrollToTopLink';
import { 
  FiBook, 
  FiFileText, 
  FiVideo, 
  FiExternalLink, 
  FiRefreshCw, 
  FiDownload, 
  FiEye, 
  FiCheckCircle, 
  FiAlertCircle, 
  FiX, 
  FiPlay, 
  FiFolder, 
  FiLayers, 
  FiUser, 
  FiArrowRight,
  FiChevronDown,
  FiUploadCloud,
  FiMessageCircle
} from 'react-icons/fi';
import libraryShelfCloseup from '../assets/library_shelf_closeup.jpg';
import libraryHero from '../assets/library_hero.jpg';
import libraryStudyGuides from '../assets/library_study_guides.jpg';
import CourseFoldersSection from '../components/Resources/CourseFoldersSection';
import ResourceTaskbar from '../components/Resources/ResourceTaskbar';
import ResourceHeroBanner from '../components/Resources/ResourceHeroBanner';
import ResourceAuthModal from '../components/Resources/ResourceAuthModal';
import ResourcePreviewModal from '../components/Resources/ResourcePreviewModal';
import { 
  fetchResources, 
  fetchResourceCategories, 
  recordResourceDownload, 
  recordResourceView,
  storageService,
  supabase
} from '@nacos/supabase';
import { getAppUrls } from '@nacos/config/urls';
import { resolveWebsiteSeo, applySeoMetadata } from '@nacos/config/seo';

// Pure real-time resource catalog connected to Supabase & Backblaze B2

const Resources = ({ isPreviewPage = false }) => {
  const { id: routeResourceId, levelSlug, semesterSlug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isPreviewRoute = Boolean(isPreviewPage || routeResourceId || location.pathname.includes('/preview'));
  const [previewNotFound, setPreviewNotFound] = useState(false);

  // Active Filter States (Strictly Level and Semester per requirement)
  const [selectedLevel, setSelectedLevel] = useState('All Levels');
  const [selectedSemester, setSelectedSemester] = useState('All Semesters');
  const [activeCategory, setActiveCategory] = useState('All Resources');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Data States
  const [resources, setResources] = useState([]);
  const [_categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);

  // Authentication State
  const [user, setUser] = useState(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('nacos_user');
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch (e) {
          console.warn('Failed to parse nacos_user from localStorage', e);
        }
      }
    }
    return null;
  });

  // Modal States
  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);
  const [targetResource, setTargetResource] = useState(null);
  const [targetFolderLabel, setTargetFolderLabel] = useState('');
  const [isInsideFolder, setIsInsideFolder] = useState(false);
  const [matchingFolderCount, setMatchingFolderCount] = useState(0);
  const [_folderResetSignal, _setFolderResetSignal] = useState(0);
  const [activePreviewResource, setActivePreviewResource] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Hero Section States
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  // Listen for user login/logout events across tabs
  useEffect(() => {
    const handleUserUpdate = () => {
      const stored = localStorage.getItem('nacos_user');
      if (stored) {
        try {
          setUser(JSON.parse(stored));
        } catch {
          setUser(null);
        }
      } else {
        setUser(null);
      }
    };

    window.addEventListener('storage', handleUserUpdate);
    window.addEventListener('nacos_user_updated', handleUserUpdate);
    window.addEventListener('nacos_user_logged_out', handleUserUpdate);
    return () => {
      window.removeEventListener('storage', handleUserUpdate);
      window.removeEventListener('nacos_user_updated', handleUserUpdate);
      window.removeEventListener('nacos_user_logged_out', handleUserUpdate);
    };
  }, []);

  const pendingDownloadHandledRef = useRef(false);

  // Handle cross-app auth session returned via URL hash (#auth_user=...)
  useEffect(() => {
    try {
      const hash = window.location.hash;
      if (hash && hash.includes('auth_user=')) {
        const rawData = hash.substring(hash.indexOf('auth_user=') + 10);
        const cleanData = decodeURIComponent(rawData);
        const userData = JSON.parse(cleanData);
        if (userData && (userData.id || userData.registration_number || userData.regNo)) {
          localStorage.setItem('nacos_user', JSON.stringify(userData));
          localStorage.setItem('nacos_last_activity', Date.now().toString());
          setUser(userData);
          window.dispatchEvent(new Event('nacos_user_updated'));

          // Remove the hash fragment cleanly from URL bar without causing page reload
          const cleanUrl = window.location.pathname + window.location.search;
          window.history.replaceState(null, '', cleanUrl);

          const studentName = userData.firstName || userData.name || 'Student';
          showToast(`Welcome back, ${studentName}! Authenticated successfully.`);
        }
      }
    } catch (e) {
      console.warn('Error reading auth hash session:', e);
    }
  }, []);

  // Dynamic SEO metadata for resource preview route
  useEffect(() => {
    if (isPreviewRoute && routeResourceId) {
      applySeoMetadata(
        resolveWebsiteSeo(location.pathname, {
          resource: activePreviewResource,
          notFound: previewNotFound
        })
      );
    }
  }, [isPreviewRoute, routeResourceId, location.pathname, activePreviewResource, previewNotFound]);

  // Synchronize route parameter with active resource preview (supports direct URL, refresh & browser Back/Forward)
  useEffect(() => {
    if (!routeResourceId) {
      if (activePreviewResource) {
        setActivePreviewResource(null);
        setPreviewUrl(null);
        setPreviewNotFound(false);
      }
      return;
    }

    const found = resources.find(r => String(r.id) === String(routeResourceId) || String(r.slug) === String(routeResourceId));
    if (found) {
      openPreviewModal(found);
    } else {
      setIsLoadingPreview(true);
      setPreviewNotFound(false);
      if (supabase) {
        supabase
          .from('resources')
          .select('id, title, slug, description, course_code, level, semester, resource_type, file_type, file_extension, file_name, file_size, storage_key, download_count, view_count, is_active, is_published, created_at')
          .or(`id.eq.${routeResourceId},slug.eq.${routeResourceId}`)
          .maybeSingle()
          .then(({ data, error }) => {
            if (data && !error) {
              openPreviewModal(data);
            } else {
              setIsLoadingPreview(false);
              setPreviewNotFound(true);
            }
          })
          .catch(() => {
            setIsLoadingPreview(false);
            setPreviewNotFound(true);
          });
      } else {
        setIsLoadingPreview(false);
        setPreviewNotFound(true);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeResourceId, resources]);

  // Handle escape key to exit preview
  useEffect(() => {
    if (activePreviewResource || isPreviewRoute) {
      const handleEscape = (e) => {
        if (e.key === 'Escape') {
          if (routeResourceId || location.pathname.includes('/preview')) {
            navigate('/resources');
          } else {
            setActivePreviewResource(null);
            setPreviewUrl(null);
          }
        }
      };
      window.addEventListener('keydown', handleEscape);
      return () => window.removeEventListener('keydown', handleEscape);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePreviewResource, isPreviewRoute, routeResourceId]);

  // Auto-trigger pending download once student is authenticated and resource catalog has loaded
  useEffect(() => {
    if (!user || resources.length === 0 || pendingDownloadHandledRef.current) return;

    try {
      const params = new URLSearchParams(window.location.search);
      const pendingDownloadId = params.get('download');
      if (pendingDownloadId) {
        const itemToDownload = resources.find(r => String(r.id) === String(pendingDownloadId));
        if (itemToDownload) {
          pendingDownloadHandledRef.current = true;
          // Clean the download param from URL bar
          params.delete('download');
          const newSearch = params.toString() ? `?${params.toString()}` : '';
          window.history.replaceState(null, '', window.location.pathname + newSearch);

          showToast(`Resuming download for "${itemToDownload.title}"...`);
          executeDownload(itemToDownload);
        }
      }
    } catch (e) {
      console.warn('Error handling pending download:', e);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, resources]);

  // Debounce search query
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 280);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Load Categories on mount from Supabase
  useEffect(() => {
    async function loadCategories() {
      const res = await fetchResourceCategories();
      if (res.data && res.data.length > 0) {
        setCategories(res.data);
      } else {
        setCategories([]);
      }
    }
    loadCategories();
  }, []);

  // Load Resources from Supabase / Seed Fallback
  const loadResourceData = useCallback(async () => {
    setIsLoading(true);
    try {
      // Map UI filters to Supabase query parameters
      const levelParam = selectedLevel === 'All Levels' 
        ? null 
        : parseInt(selectedLevel.replace(' Level', ''), 10);
      
      const semesterParam = selectedSemester === 'All Semesters' 
        ? null 
        : selectedSemester;

      const _categoryParam = activeCategory === 'All Resources' 
        ? null 
        : activeCategory.toLowerCase().replace(/s$/, '');

      const res = await fetchResources({
        level: levelParam,
        semester: semesterParam,
        search: debouncedSearch,
        limit: 100
      });

      if (res.data && res.data.length > 0) {
        let items = res.data;
        // Filter by category if specified
        if (activeCategory !== 'All Resources') {
          const matchCat = activeCategory.toLowerCase();
          const cleanMatch = matchCat.replace(/s$/, '');
          items = items.filter(r => {
            const catName = (r.category?.name || '').toLowerCase();
            const catSlug = (r.category?.slug || '').toLowerCase();
            const resType = (r.resource_type || '').toLowerCase();
            return (
              catName.includes(matchCat) ||
              matchCat.includes(catName) ||
              catSlug.includes(cleanMatch) ||
              catSlug.includes(matchCat) ||
              resType.includes(cleanMatch) ||
              `${resType}s` === matchCat ||
              resType === matchCat
            );
          });
        }
        setResources(items);
      } else {
        setResources([]);
      }
    } catch (err) {
      console.warn('Supabase fetch error:', err);
      setResources([]);
    } finally {
      setIsLoading(false);
    }
  }, [selectedLevel, selectedSemester, activeCategory, debouncedSearch]);

  useEffect(() => {
    loadResourceData();
  }, [loadResourceData]);

  const showToast = (msg, type = 'success') => {
    setToastMessage({ text: msg, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Preview Handler: Direct Fullscreen Preview with Dedicated URL
  const handlePreviewClick = (resource) => {
    navigate(`/resources/preview/${resource.id || resource.slug}`);
  };

  const isUserLoggedIn = Boolean(
    user && (user.id || user.regNo || user.matric || user.registration_number || user.email)
  );

  // Auth Guard Handler: Trigger Download or Prompt Sign-In
  const handleDownloadClick = (resource) => {
    if (!isUserLoggedIn) {
      setTargetFolderLabel('');
      setTargetResource(resource);
      setIsSignInModalOpen(true);
      return;
    }

    // User is logged in: proceed with direct download
    executeDownload(resource);
  };

  // Auth Guard Handler: Require NACOS Login to Access Course Folders
  const handleRequireFolderAuth = (folderLabel) => {
    setTargetResource(null);
    setTargetFolderLabel(folderLabel || 'Course Folders');
    setIsSignInModalOpen(true);
  };

  // Open Preview Modal
  const openPreviewModal = async (resource) => {
    if (!resource) return;
    setActivePreviewResource(resource);
    setIsLoadingPreview(true);
    setPreviewUrl(null);
    setPreviewNotFound(false);

    // Record view analytics in database
    if (resource.id) {
      recordResourceView(resource.id, { userId: user?.id || null }).catch(err => console.warn(err));
    }

    try {
      const url = await storageService.getPreviewUrl(resource.storage_key);
      setPreviewUrl(url || resource.storage_key);
    } catch {
      setPreviewUrl(resource.storage_key);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  // Execute Download
  const executeDownload = async (resource) => {
    setDownloadingId(resource.id);
    try {
      // 1. Record download count in database
      if (resource.id) {
        recordResourceDownload(resource.id, {
          userId: user?.id || null,
          userAgent: navigator.userAgent
        }).catch(err => console.warn(err));
      }

      // Optimistically increment download count in UI
      setResources(prev => prev.map(r => r.id === resource.id ? { ...r, download_count: (r.download_count || 0) + 1 } : r));

      // 2. Obtain download URL from Backblaze B2
      let url = await storageService.getDownloadUrl(resource.storage_key, {
        downloadFileName: resource.file_name || `${resource.title}.${resource.file_extension || 'pdf'}`
      });

      if (!url) {
        url = `/downloads/${resource.file_name || 'document.pdf'}`;
      }

      // 3. Initiate silent background download (never opens a new tab or link)
      const downloadFileName = resource.file_name || `${resource.course_code || resource.title || 'Resource'}.${resource.file_extension || 'pdf'}`;
      showToast(`Preparing download for "${resource.title}"...`, 'info');

      await storageService.downloadFile(url, downloadFileName);
      showToast(`Downloaded "${resource.title}" successfully!`);
    } catch (err) {
      console.error('Download execution error:', err);
      showToast(err.message || 'Download failed. Please try again.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  // Redirect to Portal Sign-In
  const handleRedirectToSignIn = () => {
    const portalUrl = getAppUrls().portal;
    let returnUrl = window.location.href;
    if (targetResource?.id) {
      try {
        const urlObj = new URL(window.location.href);
        urlObj.searchParams.set('download', targetResource.id);
        returnUrl = urlObj.toString();
      } catch {
        const separator = returnUrl.includes('?') ? '&' : '?';
        returnUrl = `${returnUrl}${separator}download=${encodeURIComponent(targetResource.id)}`;
      }
    }
    const loginTarget = `${portalUrl}/login?redirect=${encodeURIComponent(returnUrl)}`;
    window.location.href = loginTarget;
  };

  const handleResetFilters = () => {
    setSelectedLevel('All Levels');
    setSelectedSemester('All Semesters');
    setActiveCategory('All Resources');
    setSearchQuery('');
  };

  const hasActiveFilters = selectedLevel !== 'All Levels' || selectedSemester !== 'All Semesters' || searchQuery.trim() !== '' || activeCategory !== 'All Resources';

  const formatFileSize = (bytes) => {
    if (!bytes || bytes <= 0) return 'Standard PDF';
    if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
    return `${(bytes / 1024).toFixed(0)} KB`;
  };

  const _getResourceIcon = (type, ext) => {
    const clean = (type || ext || '').toLowerCase();
    if (clean.includes('video') || clean.includes('mp4')) {
      return <FiVideo className="text-3xl sm:text-4xl text-[#4bd043]" />;
    }
    if (clean.includes('book')) {
      return <FiBook className="text-3xl sm:text-4xl text-[#4bd043]" />;
    }
    return <FiFileText className="text-3xl sm:text-4xl text-[#4bd043]" />;
  };



  // Hero carousel slides inspired by the literature / academic archive hero layout
  const heroSlides = useMemo(() => [
    {
      id: 'ebooks',
      title: 'THE ULTIMATE GUIDE TO FREE EBOOKS',
      subtitle: 'Not sure what to study next? Explore our catalog of public domain books, verified lecture notes, and departmental textbooks. Some real gems are hidden in our library.',
      linkText: 'Read more',
      category: 'Books',
      bgImage: libraryShelfCloseup,
    },
    {
      id: 'past-questions',
      title: 'PAST QUESTIONS & EXAM ARCHIVES',
      subtitle: 'Accelerate your semester revision with curated previous year question papers, marking schemes, and model solutions across 100L – 500L.',
      linkText: 'Explore past papers',
      category: 'Past Questions',
      bgImage: libraryHero,
    },
    {
      id: 'handouts',
      title: 'OFFICIAL HANDOUTS & STUDY GUIDES',
      subtitle: 'Browse authentic lecture notes, syllabus companion guides, and slides prepared for FUTO Computer Science undergraduates.',
      linkText: 'Explore handouts',
      category: 'Handouts',
      bgImage: libraryStudyGuides,
    }
  ], []);

  // Auto-advance hero carousel every 7 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % heroSlides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const scrollToCatalog = () => {
    const el = document.getElementById('catalog-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleHeroSearchSubmit = (e) => {
    e.preventDefault();
    scrollToCatalog();
  };

  const _handleSelectCategoryFromHero = (cat) => {
    setActiveCategory(cat);
    scrollToCatalog();
  };

  const _handleSelectLevelFromHero = (lvl) => {
    setSelectedLevel(lvl);
    scrollToCatalog();
  };

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#041801] text-gray-900 dark:text-white transition-colors duration-300">
      <Navbar />

      {/* Toast notification banner */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 p-3.5 rounded bg-white dark:bg-[#083002] border border-emerald-500/40 text-gray-900 dark:text-white shadow-xl flex items-center gap-2.5 animate-in fade-in slide-in-from-top-3 duration-200">
          {toastMessage.type === 'error' ? (
            <FiAlertCircle className="w-4 h-4 text-red-500" />
          ) : (
            <FiCheckCircle className="w-4 h-4 text-[#138601] dark:text-[#4bd043]" />
          )}
          <span className="text-xs font-semibold">{toastMessage.text}</span>
        </div>
      )}



      <ResourceTaskbar
        selectedLevel={selectedLevel}
        setSelectedLevel={setSelectedLevel}
        selectedSemester={selectedSemester}
        setSelectedSemester={setSelectedSemester}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        user={user}
        handleRedirectToSignIn={handleRedirectToSignIn}
        handleHeroSearchSubmit={handleHeroSearchSubmit}
        scrollToCatalog={scrollToCatalog}
      />

      <ResourceHeroBanner
        heroSlides={heroSlides}
        activeSlideIndex={activeSlideIndex}
        setActiveSlideIndex={setActiveSlideIndex}
        setActiveCategory={setActiveCategory}
        scrollToCatalog={scrollToCatalog}
      />

      {/* ─── Main Resources Section (Unified Catalog & Archive) ─── */}
      <main id="catalog-section" className="flex-grow site-container w-full py-8 sm:py-10">
        
        {/* Catalog Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-6 border-b border-[#138601]/20 dark:border-[#138601]/30 gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-black dark:text-white tracking-tight flex items-center gap-2">
              <span>Catalog &amp; Archive</span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-[#138601]/10 dark:bg-[#138601]/30 text-[#138601] dark:text-[#4bd043]">
                {resources.length} Available
              </span>
            </h2>
            <p className="text-xs text-gray-500 dark:text-green-200/70 mt-0.5">
              Browse course folders by level &amp; semester, or filter individual materials below.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#138601]/10 dark:bg-[#138601]/20 border border-[#138601]/30 text-xs text-[#138601] dark:text-[#4bd043] font-semibold">
                <FiCheckCircle className="w-3.5 h-3.5" />
                <span>Signed in as {user.firstName || user.name || 'Student'}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRedirectToSignIn}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#138601] hover:bg-[#0f6c01] text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer"
              >
                <FiUser className="w-3.5 h-3.5" />
                <span>Portal Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* ─── Category Filter Pills & Reset Action ─── */}
        {!isInsideFolder && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 sm:mb-8">
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1.5 sm:pb-0 scrollbar-none -mx-3 px-3 sm:mx-0 sm:px-0">
              {['All Resources', 'Handouts', 'Books', 'Past Questions', 'Videos', 'Tutorials'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 sm:px-3.5 py-1.5 rounded font-semibold text-xs whitespace-nowrap transition-colors cursor-pointer border shrink-0 ${
                    activeCategory === cat
                      ? 'bg-[#138601] text-white border-[#138601] shadow-xs'
                      : 'bg-[#f2fbf1] dark:bg-[#083002] text-black dark:text-green-100 border-[#138601]/20 dark:border-[#138601]/30 hover:bg-[#e2f7df] dark:hover:bg-[#138601]/20'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 text-xs">
              {hasActiveFilters && (
                <button
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 text-xs text-[#138601] dark:text-[#4bd043] font-semibold hover:underline cursor-pointer"
                >
                  <FiRefreshCw className="w-3 h-3" />
                  <span>Reset Filters</span>
                </button>
              )}
              <span className="text-xs text-gray-500 dark:text-green-200/70 font-medium">
                Showing <strong className="text-gray-900 dark:text-white">{resources.length}</strong> resources
              </span>
            </div>
          </div>
        )}

        {/* ─── Unified File Manager Grid: Folders First, Documents Flow Directly After ─── */}
        <CourseFoldersSection
          levelSlug={levelSlug}
          semesterSlug={semesterSlug}
          selectedLevel={selectedLevel}
          selectedSemester={selectedSemester}
          searchQuery={debouncedSearch}
          isLoggedIn={isUserLoggedIn}
          onRequireAuth={handleRequireFolderAuth}
          onDrillStateChange={setIsInsideFolder}
          onFolderMatchCountChange={setMatchingFolderCount}
          onToast={(msg, type) => showToast(msg, type)}
        >
          {isLoading ? (
            [1, 2, 3, 4].map((i) => (
              <div key={`skeleton-${i}`} className="rounded-2xl bg-gray-100/70 dark:bg-white/[0.06] border border-gray-200/70 dark:border-white/[0.08] p-3.5 space-y-3 animate-pulse">
                <div className="w-12 h-14 mx-auto bg-gray-200 dark:bg-white/10 rounded-lg" />
                <div className="h-3.5 bg-gray-200 dark:bg-white/10 rounded w-4/5 mx-auto" />
                <div className="h-3 bg-gray-200 dark:bg-white/10 rounded w-1/2 mx-auto" />
                <div className="h-8 bg-gray-200 dark:bg-white/10 rounded-lg w-full" />
              </div>
            ))
          ) : (
            resources.map((resource) => {
              const ext = String(resource.file_extension || '').toLowerCase();
              const rawType = String(resource.resource_type || resource.category?.name || '').trim();
              const type = rawType.toLowerCase();
              const isVideo = type.includes('video') || ext === 'mp4' || ext === 'mkv';
              const isBook = type.includes('book') || ext === 'epub';
              const isPastQuestion = type.includes('past') || type.includes('question') || type === 'pq';
              const isHandout = type.includes('handout') || type.includes('note') || type.includes('slide');
              const isTutorial = type.includes('tutorial') || type.includes('guide');
              const isDoc = ext === 'doc' || ext === 'docx' || ext === 'ppt' || ext === 'pptx';

              const resourceTypeLabel = isPastQuestion
                ? 'Past Question'
                : isHandout
                  ? 'Handout'
                  : isBook
                    ? 'Book'
                    : isVideo
                      ? 'Video'
                      : isTutorial
                        ? 'Tutorial'
                        : rawType
                          ? rawType
                              .replace(/[_-]+/g, ' ')
                              .replace(/\b\w/g, (c) => c.toUpperCase())
                              .replace(/s$/i, '')
                          : null;

              const resourceTypePillClass = isPastQuestion
                ? 'bg-rose-500/12 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border-rose-400/30'
                : isHandout
                  ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border-emerald-400/30'
                  : isBook
                    ? 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 border-indigo-400/30'
                    : isVideo
                      ? 'bg-purple-500/12 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300 border-purple-400/30'
                      : isTutorial
                        ? 'bg-teal-500/12 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300 border-teal-400/30'
                        : 'bg-slate-500/12 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300 border-slate-400/30';

              const badgeColor = isVideo
                ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-400/30'
                : isBook
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/30'
                  : isDoc
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-400/30'
                    : 'bg-red-500/15 text-red-600 dark:text-red-300 border-red-400/30';

              const extLabel = (resource.file_extension || (isVideo ? 'MP4' : 'PDF')).toUpperCase();

              const rawSem = String(resource.semester || '').toLowerCase();
              const isFirstSem = rawSem.includes('first') || rawSem.includes('1st') || rawSem.includes('harmattan');
              const isSecondSem = rawSem.includes('second') || rawSem.includes('2nd') || rawSem.includes('rain');
              const semLabel = isFirstSem ? '1st Sem' : isSecondSem ? '2nd Sem' : null;
              const semPillClass = isFirstSem
                ? 'bg-sky-500/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300 border-sky-400/30'
                : 'bg-amber-500/12 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border-amber-400/30';
              const shortLevel = resource.level ? `${String(resource.level).replace(/\s*Level/i, '').trim()}L` : null;

              return (
                <div
                  key={resource.id}
                  className="group flex flex-col justify-between p-3 sm:p-4 rounded-2xl bg-gray-100/70 dark:bg-white/[0.06] hover:bg-gray-200/70 dark:hover:bg-white/[0.11] border border-gray-200/70 dark:border-white/[0.08] transition-all duration-200 text-center"
                >
                  {/* File Icon & Details */}
                  <button
                    type="button"
                    onClick={() => handlePreviewClick(resource)}
                    className="flex flex-col items-center w-full cursor-pointer"
                    title={`Open ${resource.title}`}
                  >
                    <div className={`relative w-14 h-16 rounded-xl border flex flex-col items-center justify-center shadow-xs transition-transform duration-200 group-hover:scale-105 ${badgeColor}`}>
                      {isVideo ? (
                        <FiVideo className="w-6 h-6" />
                      ) : isBook ? (
                        <FiBook className="w-6 h-6" />
                      ) : (
                        <FiFileText className="w-6 h-6" />
                      )}
                      <span className="mt-1 text-[9px] font-extrabold tracking-wider leading-none uppercase">
                        {extLabel.slice(0, 4)}
                      </span>
                    </div>

                    {resourceTypeLabel && (
                      <span className={`mt-2 px-2 py-0.5 rounded-md text-[10px] font-bold border leading-none ${resourceTypePillClass}`}>
                        {resourceTypeLabel}
                      </span>
                    )}

                    <h3 className="mt-2 text-xs sm:text-sm font-semibold text-gray-900 dark:text-white leading-snug line-clamp-2 w-full group-hover:text-[#138601] dark:group-hover:text-[#4bd043] transition-colors">
                      {resource.title}
                    </h3>

                    <p className="mt-1 text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400 truncate max-w-full">
                      {[
                        resource.course_code || null,
                        formatFileSize(resource.file_size)
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>

                    {(shortLevel || semLabel) && (
                      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                        {shortLevel && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-gray-200/80 dark:bg-white/10 text-gray-700 dark:text-gray-200 leading-none">
                            {shortLevel}
                          </span>
                        )}
                        {semLabel && (
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border leading-none ${semPillClass}`}>
                            {semLabel}
                          </span>
                        )}
                      </div>
                    )}
                  </button>

                  {/* Compact File Actions */}
                  <div className="mt-3 pt-2.5 border-t border-gray-200/80 dark:border-white/[0.08] grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePreviewClick(resource)}
                      className="flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-black/30 hover:bg-gray-50 dark:hover:bg-black/50 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-white/10 transition-colors cursor-pointer"
                      title={isVideo ? 'Watch' : 'Preview'}
                    >
                      <FiEye className="w-3 h-3" />
                      <span className="hidden sm:inline">{isVideo ? 'Watch' : 'Open'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={downloadingId === resource.id}
                      onClick={() => handleDownloadClick(resource)}
                      className="flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold text-white bg-[#138601] hover:bg-[#0f6c01] transition-colors cursor-pointer disabled:opacity-60"
                      title="Download"
                    >
                      <FiDownload className="w-3 h-3" />
                      <span className="hidden sm:inline">{downloadingId === resource.id ? '...' : 'Save'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </CourseFoldersSection>

        {/* Empty state when no folders or individual resources match */}
        {!isInsideFolder && !isLoading && resources.length === 0 && matchingFolderCount === 0 && (
          <div className="text-center py-12 px-4 bg-white dark:bg-[#083002] rounded-2xl border border-dashed border-gray-300 dark:border-[#138601]/30">
            <FiSearch className="mx-auto text-4xl text-gray-400 dark:text-gray-500 mb-3" />
            <h3 className="text-base font-bold text-gray-800 dark:text-white">No academic resources found</h3>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 mt-1 max-w-md mx-auto leading-relaxed">
              We couldn't find any resources matching your selected level, semester, or search query. Try adjusting your filter parameters.
            </p>
            <button
              onClick={handleResetFilters}
              className="mt-4 px-4 py-2 bg-[#138601] hover:bg-[#0f6c01] text-white font-semibold rounded text-xs transition-colors shadow-xs cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>
        )}

        {/* ─── Community Contribution Callout Banner (Before Footer) ─── */}
        <section className="pt-8 pb-4">
          <div className="relative overflow-hidden bg-[#062903] dark:bg-[#031902] text-white px-6 py-12 sm:px-14 sm:py-16 text-center rounded-tl-2xl rounded-tr-[70px] sm:rounded-tr-[100px] rounded-bl-[70px] sm:rounded-bl-[100px] rounded-br-sm shadow-2xl border border-[#138601]/40">
            {/* Ambient Background Glows */}
            <div className="absolute top-0 right-0 w-80 h-80 bg-[#138601]/20 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
            <div className="absolute bottom-0 left-0 w-80 h-80 bg-[#138601]/15 rounded-full blur-3xl pointer-events-none -ml-20 -mb-20" />

            <div className="relative z-10 max-w-2xl mx-auto space-y-3 sm:space-y-4">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight uppercase text-white drop-shadow-sm">
                HAVE RESOURCES TO SHARE?
              </h2>
              <p className="max-w-xl mx-auto text-xs sm:text-sm md:text-base text-gray-200/95 dark:text-green-100/90 leading-relaxed font-normal">
                Contribute to the community. If you have study guides or notes that could help your peers, synchronize them with our repository.
              </p>
              <div className="pt-2 flex justify-center">
                <ScrollToTopLink
                  to="/contact"
                  className="inline-flex items-center justify-center gap-2.5 px-8 py-3 bg-[#138601] hover:bg-[#0f6c01] text-white text-xs sm:text-sm font-bold uppercase tracking-wider border-2 border-white rounded-tl-md rounded-tr-2xl rounded-bl-2xl rounded-br-md shadow-md hover:shadow-xl transition-all duration-200 transform hover:-translate-y-0.5 cursor-pointer min-h-[44px]"
                >
                  <FiMessageCircle className="w-4 h-4 text-white shrink-0" />
                  <span>CONTACT</span>
                  <FiArrowRight className="w-4 h-4 text-white shrink-0" />
                </ScrollToTopLink>
              </div>
            </div>
          </div>
        </section>
      </main>

      <ResourceAuthModal
        isOpen={isSignInModalOpen}
        onClose={() => {
          setIsSignInModalOpen(false);
          setTargetResource(null);
          setTargetFolderLabel('');
        }}
        targetFolderLabel={targetFolderLabel}
        targetResource={targetResource}
        handleRedirectToSignIn={handleRedirectToSignIn}
      />

      <ResourcePreviewModal
        activePreviewResource={activePreviewResource}
        isPreviewRoute={isPreviewRoute}
        isLoadingPreview={isLoadingPreview}
        previewNotFound={previewNotFound}
        previewUrl={previewUrl}
        formatFileSize={formatFileSize}
        handleDownloadClick={handleDownloadClick}
        onClose={() => {
          setActivePreviewResource(null);
          setPreviewUrl(null);
          setPreviewNotFound(false);
          if (routeResourceId || location.pathname.includes('/preview')) {
            navigate('/resources');
          }
        }}
        onReturnToCatalog={() => navigate('/resources')}
      />



      <Footer />
    </div>
  );
};

export default Resources;
