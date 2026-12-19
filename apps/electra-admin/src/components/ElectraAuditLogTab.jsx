import React from 'react';
import { Download, RefreshCw } from 'lucide-react';

export default function ElectraAuditLogTab({
  currentElection,
  results,
  logoLight,
  isDark,
  reloadData,
  generateElectionResultsPdf,
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black font-display tracking-tight">
            Cryptographic Tally Ledger ({currentElection?.session})
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Immutable vote tallies verified directly from authenticated voter signatures.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => generateElectionResultsPdf({ election: currentElection, resultsData: results, logoUrl: logoLight })}
            className="px-3.5 py-1.5 rounded-[var(--radius-control)] text-xs font-bold bg-[#138601] text-white hover:bg-[#0f6c01] shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Results (PDF)</span>
          </button>
          <button
            type="button"
            onClick={reloadData}
            className="px-3.5 py-1.5 rounded-[var(--radius-control)] text-xs font-bold bg-white dark:bg-[#083002] text-gray-700 dark:text-gray-200 hover:bg-gray-50 border border-gray-200 dark:border-[#138601]/30 shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#138601]" />
            <span>Refresh Tallies</span>
          </button>
        </div>
      </div>

      <div className="space-y-6">
        {results.resultsByPost.map(({ post, totalVotes, candidates }) => (
          <div
            key={post.id}
            className={`p-6 rounded-[var(--radius-card)] border space-y-4 shadow-xs ${
              isDark ? 'bg-[#083002]/60 border-[#138601]/25 text-white' : 'bg-white border-gray-200 text-gray-900'
            }`}
          >
            <div className="flex justify-between items-center pb-3 border-b border-gray-100 dark:border-white/10">
              <h3 className="text-base font-bold">{post.title}</h3>
              <span className="text-xs font-mono text-[#138601] dark:text-[#4bd043] font-bold bg-green-50 dark:bg-green-950/40 px-2.5 py-1 rounded-[var(--radius-control)] border border-green-200 dark:border-green-800/40">
                {totalVotes} Ballots Cast
              </span>
            </div>

            <div className="space-y-3">
              {candidates.length > 0 ? (
                candidates.map((cnd) => (
                  <div key={cnd.id} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">{cnd.name}</span>
                      <span className="font-mono text-[#138601] dark:text-[#4bd043] font-bold">
                        {cnd.votesCount || 0} ({cnd.percentage}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-gray-100 dark:bg-black/40 rounded-full overflow-hidden border border-gray-200 dark:border-white/5">
                      <div
                        className="h-full bg-gradient-to-r from-[#138601] to-[#4bd043] rounded-full transition-all duration-500"
                        style={{ width: `${cnd.percentage}%` }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-gray-400 italic">No candidates registered</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
