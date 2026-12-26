import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  useQuery,
  useQueryClient,
  QUERY_KEYS,
  patchElectionResultsInCache,
  useElectionUIStore
} from '@nacos/state';
import { 
  Users, 
  Vote, 
  RefreshCw, 
  Clock, 
  Sparkles, 
  Award,
  Wifi,
  Zap,
  BarChart3,
  ArrowLeft
} from 'lucide-react';
import ContestantAvatar from '../components/ContestantAvatar';
import { 
  getLiveElectionResults, 
  apiGetAuthoritativeResults, 
  subscribeToElectionResults,
  getActiveElection,
  fetchLiveElectraData 
} from '@nacos/supabase/electraService';

export default function LiveResultsPage() {
  const queryClient = useQueryClient();
  const activeElection = useElectionUIStore((s) => s.activeElection) || getActiveElection();
  const setActiveElection = useElectionUIStore((s) => s.setActiveElection);
  const _lastLivePing = useElectionUIStore((s) => s.lastLivePing);
  const recentUpdates = useElectionUIStore((s) => s.recentUpdates);
  const recordRealtimePing = useElectionUIStore((s) => s.recordRealtimePing);
  const electionId = activeElection?.id || null;

  const [_connectionStatus, setConnectionStatus] = useState('connecting'); // 'connected' | 'connecting' | 'disconnected'
  const lastAuthoritativeTimeRef = useRef(0);

  const {
    data: resultsData = getLiveElectionResults(electionId),
    isFetching: isRefreshing,
    refetch
  } = useQuery({
    queryKey: QUERY_KEYS.electionResults(electionId),
    staleTime: 60 * 1000, // Keep tallies cached across route changes; Realtime patches in-place
    initialData: () => {
      const cached = getLiveElectionResults(electionId);
      return cached?.resultsByPost?.length > 0 ? cached : undefined;
    },
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      let targetId = electionId;
      if (!targetId) {
        const { election: liveEl } = await fetchLiveElectraData();
        if (liveEl) {
          setActiveElection(liveEl);
          targetId = liveEl.id;
        }
      }
      if (!targetId) return getLiveElectionResults(null);
      const data = await apiGetAuthoritativeResults(targetId);
      if (data && data.success && data.resultsByPost) {
        lastAuthoritativeTimeRef.current = Date.now();
        return {
          totalBallots: data.totalBallots || 0,
          resultsByPost: data.resultsByPost || [],
          turnoutByLevel: data.turnoutByLevel || {},
          lastUpdated: data.lastUpdated || new Date().toISOString()
        };
      }
      return getLiveElectionResults(targetId);
    }
  });

  const fetchAuthoritative = useCallback(
    async (force = false) => {
      if (force) {
        await refetch();
      } else {
        await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.electionResults(electionId) });
      }
    },
    [electionId, queryClient, refetch]
  );

  // In-place real-time atomic update handler (updates cache without DB reload)
  const handleRealtimeUpdate = useCallback(
    (payload) => {
      if (!payload || !payload.updates || !Array.isArray(payload.updates)) return;
      recordRealtimePing(payload.updates.map((u) => u.candidate_id));
      patchElectionResultsInCache(queryClient, electionId, payload);
    },
    [electionId, queryClient, recordRealtimePing]
  );

  // Lifecycle: WebSocket subscription + reconnect/visibility reconciliation only when stale
  useEffect(() => {
    setConnectionStatus('connecting');
    const unsubscribe = subscribeToElectionResults({
      electionId,
      onUpdate: (payload) => {
        setConnectionStatus('connected');
        handleRealtimeUpdate(payload);
      },
      onReconnect: () => {
        setConnectionStatus('connected');
        if (Date.now() - lastAuthoritativeTimeRef.current > 30000) {
          fetchAuthoritative();
        }
      }
    });

    const timer = setTimeout(() => {
      setConnectionStatus('connected');
    }, 1200);

    // Tab Visibility Reconciliation only if data is older than 30s
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastAuthoritativeTimeRef.current > 30000
      ) {
        fetchAuthoritative();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Local synchronisation event listeners
    const handleLocalUpdate = () => {
      fetchAuthoritative();
    };
    window.addEventListener('nacos_electra_election_updated', handleLocalUpdate);
    window.addEventListener('nacos_electra_contestants_updated', handleLocalUpdate);
    window.addEventListener('nacos_electra_posts_updated', handleLocalUpdate);

    return () => {
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('nacos_electra_election_updated', handleLocalUpdate);
      window.removeEventListener('nacos_electra_contestants_updated', handleLocalUpdate);
      window.removeEventListener('nacos_electra_posts_updated', handleLocalUpdate);
    };
  }, [electionId, fetchAuthoritative, handleRealtimeUpdate]);

  // Visual pulse fade timer
  useEffect(() => {
    const hasKeys = Object.keys(recentUpdates).length > 0;
    if (!hasKeys) return;

    const timeout = setTimeout(() => {
      const now = Date.now();
      useElectionUIStore.setState((state) => {
        const filtered = {};
        Object.entries(state.recentUpdates).forEach(([k, t]) => {
          if (now - t < 4000) filtered[k] = t;
        });
        return { recentUpdates: filtered };
      });
    }, 4000);

    return () => clearTimeout(timeout);
  }, [recentUpdates]);

  const { totalBallots, resultsByPost, lastUpdated: _lastUpdated } = resultsData;

  return (
    <div className="py-10 site-container bg-[#F8FAFC]">
      
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 mb-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6">
          {/* Left Side: Title & Subtitle */}
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight font-display">
              {activeElection?.title || 'Live Election Results'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-normal">
              Live results, updated in real time.
            </p>
          </div>

          {/* Right Side: Total Ballots / Voters Counter Card */}
          <div className="bg-slate-50/80 sm:bg-white border border-slate-200/80 rounded-xl sm:rounded-2xl px-5 py-3.5 sm:px-6 sm:py-4 shadow-2xs sm:shadow-xs flex items-center justify-between sm:flex-col sm:items-end shrink-0 min-w-[170px]">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block sm:mb-1">
              Total Voters
            </span>
            <div className="flex items-center sm:justify-end gap-2.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display tracking-tight">
                {(totalBallots || 0).toLocaleString()}
              </span>
              <button
                type="button"
                onClick={() => fetchAuthoritative(true)}
                disabled={isRefreshing}
                title="Refresh Results"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#138601]' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results by Contested Position */}
      <div className="space-y-6">
        {!activeElection ? (
          <div className="py-16 text-center rounded-[var(--radius-card)] bg-white border border-slate-200 p-8 shadow-2xs">
            <BarChart3 className="w-10 h-10 text-slate-400 mx-auto mb-2" />
            <h3 className="text-base font-bold text-slate-900 mb-1">No Active Election Session</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Live results are offline because no election is currently active. Official tallies will be broadcast here once an election is opened.
            </p>
          </div>
        ) : resultsByPost.length === 0 ? (
          <div className="py-16 text-center rounded-[var(--radius-card)] bg-white border border-slate-200 p-8 shadow-2xs">
            <BarChart3 className="w-10 h-10 text-slate-400 mx-auto mb-2" />
            <h3 className="text-base font-bold text-slate-900 mb-1">No results recorded yet</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              No offices or votes have been recorded for {activeElection?.title || 'this election'}. Live tallies will update immediately when electors submit ballots.
            </p>
          </div>
        ) : (
          resultsByPost.map(({ post, totalVotes, candidates }) => (
          <div
            key={post.id}
            className="p-5 sm:p-6 rounded-[var(--radius-card)] bg-white border border-slate-200 shadow-2xs space-y-5"
          >
            {/* Position Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-xs font-bold font-mono bg-green-50 text-[#138601] border border-green-200">
                    {post.code}
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 font-display">
                    {post?.title}
                  </h2>
                </div>
                <p className="text-xs text-slate-500">{post.description}</p>
              </div>

              <div className="text-left sm:text-right">
                <span className="text-xs font-mono font-bold text-slate-900 block">
                  {totalVotes} {totalVotes === 1 ? 'Vote Cast' : 'Total Votes Cast'}
                </span>
              </div>
            </div>

            {/* Candidates Progress Bars */}
            <div className="space-y-4">
              {candidates.map((cnd) => {
                const isRecentlyUpdated = recentUpdates[cnd.id] && (Date.now() - recentUpdates[cnd.id] < 4000);

                return (
                  <div 
                    key={cnd.id} 
                    className={`p-2 rounded-[var(--radius-button)] transition-all duration-500 space-y-1.5 ${
                      isRecentlyUpdated ? 'bg-emerald-50/80 ring-1 ring-emerald-400' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-3">
                        <ContestantAvatar
                          src={cnd.photoUrl}
                          name={cnd.name}
                          className="w-8 h-8 rounded-[var(--radius-control)]"
                          textClassName="text-[11px]"
                        />
                        <div>
                          <span className="font-bold text-slate-900">{cnd.name}</span>
                          {isRecentlyUpdated && (
                            <span className="ml-2 px-1.5 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 animate-pulse inline-flex items-center gap-1">
                              <Zap className="w-2.5 h-2.5 text-emerald-700" />
                              <span>Live +1</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right font-mono">
                        <span className="font-bold text-[#138601] text-sm">{cnd.percentage}%</span>
                        <span className="text-slate-500 text-xs ml-2">({cnd.votesCount || 0} {cnd.votesCount === 1 ? 'vote' : 'votes'})</span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-2.5 w-full bg-slate-100 rounded-[var(--radius-control)] overflow-hidden p-0.5 border border-slate-200">
                      <div
                        className={`h-full rounded-[var(--radius-control)] transition-all duration-700 ${
                          isRecentlyUpdated
                            ? 'bg-emerald-500'
                            : cnd.votesCount > 0
                            ? 'bg-[#138601]'
                            : 'bg-slate-300'
                        }`}
                        style={{ width: `${Math.max(cnd.percentage, 2)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

          </div>
        )))}
      </div>

    </div>
  );
}
