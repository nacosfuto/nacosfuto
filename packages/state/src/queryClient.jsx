import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QUERY_KEYS } from './queryKeys.js';

const PERSIST_KEY = 'nacos_rq_cache_v1';
const PERSIST_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes max placeholder lifetime across hard reloads
const PERSISTABLE_ROOT_KEYS = new Set([
  'courses',
  'events',
  'news',
  'academic-settings',
  'id-card-settings',
  'dues-settings',
  'homepage-cms',
  'notices',
  'gallery'
]);

function readPersistedQueries() {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = localStorage.getItem(PERSIST_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePersistedQueries(store) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(PERSIST_KEY, JSON.stringify(store));
  } catch (err) {
    console.debug('[NacosState] Persist cache notice:', err);
  }
}

function evictPersistedRootKey(rootKey) {
  if (!rootKey || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const store = readPersistedQueries();
    let changed = false;
    for (const [hash, entry] of Object.entries(store)) {
      if (Array.isArray(entry?.queryKey) && entry.queryKey[0] === rootKey) {
        delete store[hash];
        changed = true;
      }
    }
    if (changed) {
      writePersistedQueries(store);
    }
  } catch (_) {}
}

export function createNacosQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 3 * 60 * 1000, // 3 minutes: in-app SPA route transitions reuse cached data
        gcTime: 30 * 60 * 1000,   // 30 minutes in memory
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        retry: 1
      }
    }
  });

  // Hydrate persisted queries with updatedAt: 0 so initial mount renders synchronously (zero blank flash),
  // while an explicit browser refresh (F5) ALWAYS revalidates once against Supabase in the background.
  const persisted = readPersistedQueries();
  const now = Date.now();
  for (const [, entry] of Object.entries(persisted)) {
    if (entry && Array.isArray(entry.queryKey) && entry.data !== undefined) {
      if (now - (entry.updatedAt || 0) < PERSIST_MAX_AGE_MS) {
        client.setQueryData(entry.queryKey, entry.data, { updatedAt: 0 });
      }
    }
  }

  return client;
}

export const nacosQueryClient = createNacosQueryClient();

/**
 * Atomically patches election vote tallies inside TanStack Query cache without re-fetching.
 */
export function patchElectionResultsInCache(queryClient, electionId, payload) {
  if (!queryClient || !payload || !Array.isArray(payload.updates)) return;
  const key = QUERY_KEYS.electionResults(electionId);
  queryClient.setQueryData(key, (prev) => {
    if (!prev || !Array.isArray(prev.resultsByPost)) return prev;

    const updatesMap = new Map();
    payload.updates.forEach((u) => {
      updatesMap.set(u.candidate_id, u.vote_count);
    });

    const updatedPosts = prev.resultsByPost.map((postGroup) => {
      let hasChanges = false;
      const newCandidates = postGroup.candidates.map((candidate) => {
        if (updatesMap.has(candidate.id)) {
          hasChanges = true;
          return { ...candidate, votesCount: updatesMap.get(candidate.id) };
        }
        return candidate;
      });

      if (!hasChanges) return postGroup;

      const newTotalVotes = newCandidates.reduce((sum, c) => sum + (c.votesCount || 0), 0);
      const candidatesWithPercent = newCandidates
        .map((c) => ({
          ...c,
          percentage: newTotalVotes > 0 ? Math.round(((c.votesCount || 0) / newTotalVotes) * 100) : 0
        }))
        .sort((a, b) => (b.votesCount || 0) - (a.votesCount || 0));

      return {
        ...postGroup,
        totalVotes: newTotalVotes,
        candidates: candidatesWithPercent,
        leadingCandidate: candidatesWithPercent[0] || null
      };
    });

    return {
      ...prev,
      totalBallots:
        payload.total_ballots != null
          ? payload.total_ballots
          : (prev.totalBallots || 0) + payload.updates.length,
      resultsByPost: updatedPosts,
      lastUpdated: payload.timestamp || new Date().toISOString()
    };
  });
}

export function NacosQueryProvider({ children, client = nacosQueryClient }) {
  useEffect(() => {
    // 1. Persist live-validated query results to localStorage
    const unsubscribeCache = client.getQueryCache().subscribe((event) => {
      if (event?.type !== 'updated') return;
      const query = event.query;
      const rootKey = Array.isArray(query?.queryKey) ? query.queryKey[0] : null;
      if (!rootKey || !PERSISTABLE_ROOT_KEYS.has(rootKey)) return;

      const data = query.state?.data;
      const updatedAt = query.state?.dataUpdatedAt || 0;
      if (data === undefined || updatedAt <= 0) return;

      const store = readPersistedQueries();
      store[query.queryHash] = {
        queryKey: query.queryKey,
        data,
        updatedAt
      };
      writePersistedQueries(store);
    });

    // 2. Targeted in-place patch & invalidation bridges for Realtime and DOM events
    const onIdCardSettingsUpdated = (e) => {
      const detail = e?.detail;
      if (detail && detail.id_card_fee != null && !isNaN(Number(detail.id_card_fee))) {
        client.setQueryData(QUERY_KEYS.idCardSettings, (prev) => ({
          ...(prev || {}),
          ...detail,
          id_card_fee: Number(detail.id_card_fee)
        }));
      } else {
        evictPersistedRootKey('id-card-settings');
        client.invalidateQueries({ queryKey: QUERY_KEYS.idCardSettings });
      }
      client.invalidateQueries({ queryKey: ['student-clearance'] });
    };

    const onDuesSettingsUpdated = (e) => {
      const detail = e?.detail;
      const amt = detail?.dues_amount ?? detail?.id_card_fee;
      if (detail && amt != null && !isNaN(Number(amt))) {
        client.setQueryData(QUERY_KEYS.duesSettings, (prev) => ({
          ...(prev || {}),
          ...detail,
          dues_amount: Number(amt)
        }));
      } else {
        evictPersistedRootKey('dues-settings');
        client.invalidateQueries({ queryKey: QUERY_KEYS.duesSettings });
      }
      client.invalidateQueries({ queryKey: ['student-clearance'] });
    };

    const onCoursesUpdated = () => {
      evictPersistedRootKey('courses');
      client.invalidateQueries({ queryKey: QUERY_KEYS.courses });
    };
    const onResultsUpdated = () => client.invalidateQueries({ queryKey: ['student-results'] });
    const onEventsUpdated = () => {
      evictPersistedRootKey('events');
      client.invalidateQueries({ queryKey: ['events'] });
    };
    const onNewsUpdated = () => {
      evictPersistedRootKey('news');
      client.invalidateQueries({ queryKey: ['news'] });
    };
    const onGalleryUpdated = () => {
      evictPersistedRootKey('gallery');
      client.invalidateQueries({ queryKey: QUERY_KEYS.gallery });
    };
    const onNoticesUpdated = () => {
      evictPersistedRootKey('notices');
      client.invalidateQueries({ queryKey: ['notices'] });
    };
    const onHomepageCmsUpdated = () => {
      evictPersistedRootKey('homepage-cms');
      client.invalidateQueries({ queryKey: QUERY_KEYS.homepageCms });
    };
    const onAcademicChanged = () => {
      evictPersistedRootKey('academic-settings');
      client.invalidateQueries({ queryKey: QUERY_KEYS.academicSettings });
      client.invalidateQueries({ queryKey: ['student-clearance'] });
    };
    const onClearanceInvalidated = () => client.invalidateQueries({ queryKey: ['student-clearance'] });

    window.addEventListener('nacos_id_card_settings_updated', onIdCardSettingsUpdated);
    window.addEventListener('nacos_dues_settings_updated', onDuesSettingsUpdated);
    window.addEventListener('nacos_courses_updated', onCoursesUpdated);
    window.addEventListener('nacos_results_updated', onResultsUpdated);
    window.addEventListener('nacos_website_events_updated', onEventsUpdated);
    window.addEventListener('nacos_news_updated', onNewsUpdated);
    window.addEventListener('nacos_website_articles_updated', onNewsUpdated);
    window.addEventListener('nacos_website_gallery_updated', onGalleryUpdated);
    window.addEventListener('nacos_notices_updated', onNoticesUpdated);
    window.addEventListener('nacos_homepage_cms_updated', onHomepageCmsUpdated);
    window.addEventListener('nacos_academic_session_changed', onAcademicChanged);
    window.addEventListener('nacos_academic_semester_changed', onAcademicChanged);
    window.addEventListener('nacos_student_cache_invalidated', onClearanceInvalidated);

    return () => {
      unsubscribeCache();
      window.removeEventListener('nacos_id_card_settings_updated', onIdCardSettingsUpdated);
      window.removeEventListener('nacos_dues_settings_updated', onDuesSettingsUpdated);
      window.removeEventListener('nacos_courses_updated', onCoursesUpdated);
      window.removeEventListener('nacos_results_updated', onResultsUpdated);
      window.removeEventListener('nacos_website_events_updated', onEventsUpdated);
      window.removeEventListener('nacos_news_updated', onNewsUpdated);
      window.removeEventListener('nacos_website_articles_updated', onNewsUpdated);
      window.removeEventListener('nacos_website_gallery_updated', onGalleryUpdated);
      window.removeEventListener('nacos_notices_updated', onNoticesUpdated);
      window.removeEventListener('nacos_homepage_cms_updated', onHomepageCmsUpdated);
      window.removeEventListener('nacos_academic_session_changed', onAcademicChanged);
      window.removeEventListener('nacos_academic_semester_changed', onAcademicChanged);
      window.removeEventListener('nacos_student_cache_invalidated', onClearanceInvalidated);
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
