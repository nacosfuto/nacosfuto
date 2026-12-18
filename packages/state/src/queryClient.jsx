import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QUERY_KEYS } from './queryKeys.js';

const PERSIST_KEY = 'nacos_rq_cache_v1';
const PERSIST_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes across hard reloads
const PERSISTABLE_ROOT_KEYS = new Set([
  'courses',
  'events',
  'news',
  'academic-settings',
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

export function createNacosQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 3 * 60 * 1000, // 3 minutes: route transitions reuse cached data
        gcTime: 30 * 60 * 1000,   // 30 minutes in memory
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        retry: 1
      }
    }
  });

  // Hydrate persisted slow-changing queries synchronously on startup
  const persisted = readPersistedQueries();
  const now = Date.now();
  for (const [, entry] of Object.entries(persisted)) {
    if (entry && Array.isArray(entry.queryKey) && entry.data !== undefined) {
      if (now - (entry.updatedAt || 0) < PERSIST_MAX_AGE_MS) {
        client.setQueryData(entry.queryKey, entry.data, { updatedAt: entry.updatedAt });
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
    // 1. Persist slow-changing query results to localStorage
    const unsubscribeCache = client.getQueryCache().subscribe((event) => {
      if (event?.type !== 'updated' || event?.action?.type !== 'success') return;
      const query = event.query;
      const rootKey = Array.isArray(query?.queryKey) ? query.queryKey[0] : null;
      if (!rootKey || !PERSISTABLE_ROOT_KEYS.has(rootKey)) return;
      const data = query.state?.data;
      if (data === undefined) return;

      const store = readPersistedQueries();
      store[query.queryHash] = {
        queryKey: query.queryKey,
        data,
        updatedAt: query.state.dataUpdatedAt || Date.now()
      };
      writePersistedQueries(store);
    });

    // 2. Targeted invalidation bridges for existing custom DOM events
    const onCoursesUpdated = () => client.invalidateQueries({ queryKey: QUERY_KEYS.courses });
    const onResultsUpdated = () => client.invalidateQueries({ queryKey: ['student-results'] });
    const onEventsUpdated = () => client.invalidateQueries({ queryKey: ['events'] });
    const onNewsUpdated = () => client.invalidateQueries({ queryKey: ['news'] });
    const onGalleryUpdated = () => client.invalidateQueries({ queryKey: QUERY_KEYS.gallery });
    const onNoticesUpdated = () => client.invalidateQueries({ queryKey: QUERY_KEYS.notices });
    const onAcademicChanged = () => client.invalidateQueries({ queryKey: QUERY_KEYS.academicSettings });
    const onClearanceInvalidated = () => client.invalidateQueries({ queryKey: ['student-clearance'] });

    window.addEventListener('nacos_courses_updated', onCoursesUpdated);
    window.addEventListener('nacos_results_updated', onResultsUpdated);
    window.addEventListener('nacos_website_events_updated', onEventsUpdated);
    window.addEventListener('nacos_news_updated', onNewsUpdated);
    window.addEventListener('nacos_website_articles_updated', onNewsUpdated);
    window.addEventListener('nacos_website_gallery_updated', onGalleryUpdated);
    window.addEventListener('nacos_notices_updated', onNoticesUpdated);
    window.addEventListener('nacos_academic_session_changed', onAcademicChanged);
    window.addEventListener('nacos_academic_semester_changed', onAcademicChanged);
    window.addEventListener('nacos_student_cache_invalidated', onClearanceInvalidated);

    return () => {
      unsubscribeCache();
      window.removeEventListener('nacos_courses_updated', onCoursesUpdated);
      window.removeEventListener('nacos_results_updated', onResultsUpdated);
      window.removeEventListener('nacos_website_events_updated', onEventsUpdated);
      window.removeEventListener('nacos_news_updated', onNewsUpdated);
      window.removeEventListener('nacos_website_articles_updated', onNewsUpdated);
      window.removeEventListener('nacos_website_gallery_updated', onGalleryUpdated);
      window.removeEventListener('nacos_notices_updated', onNoticesUpdated);
      window.removeEventListener('nacos_academic_session_changed', onAcademicChanged);
      window.removeEventListener('nacos_academic_semester_changed', onAcademicChanged);
      window.removeEventListener('nacos_student_cache_invalidated', onClearanceInvalidated);
    };
  }, [client]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
