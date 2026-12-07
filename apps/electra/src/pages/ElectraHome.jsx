import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ClipboardCheck,
  Vote,
  BarChart3,
  BookOpenCheck,
  FileText,
  Users,
  MapPin,
  Newspaper
} from 'lucide-react';
import { getActiveElection } from '@nacos/supabase/electraService';
import { Stagger, StaggerItem, FadeIn } from '@nacos/animations';

export default function ElectraHome({ 
  election, 
  onOpenBallot, 
  onRequireConnect 
}) {
  const navigate = useNavigate();
  const activeElection = election || getActiveElection();

  // The Canonical Cards strictly ordered with Accreditation (1), Vote Now (2), Results (3)
  const cards = [
    {
      id: 'accreditation',
      title: 'Accreditation',
      step: 1,
      badgeBg: 'bg-[#0B66FF]',
      icon: <ClipboardCheck className="w-7 h-7 text-white" strokeWidth={2.2} />,
      action: () => navigate('/accreditation')
    },
    {
      id: 'vote-now',
      title: 'Vote Now',
      step: 2,
      badgeBg: 'bg-[#12B76A]',
      icon: <Vote className="w-7 h-7 text-white" strokeWidth={2.2} />,
      action: () => navigate('/vote')
    },
    {
      id: 'election-results',
      title: 'Results',
      step: 3,
      badgeBg: 'bg-[#F7B900]',
      icon: <BarChart3 className="w-7 h-7 text-white" strokeWidth={2.2} />,
      action: () => navigate('/results')
    },
    {
      id: 'how-to-vote',
      title: 'How to Vote Online',
      badgeBg: 'bg-[#FF5A1F]',
      icon: <BookOpenCheck className="w-7 h-7 text-white" strokeWidth={2.2} />,
      action: () => navigate('/guidelines')
    },
    {
      id: 'candidate-manifestos',
      title: 'Candidate Manifestos',
      badgeBg: 'bg-[#F7B900]',
      icon: <FileText className="w-7 h-7 text-white" strokeWidth={2.2} />,
      action: () => navigate('/manifestos')
    },
    {
      id: 'candidates',
      title: 'Candidates',
      badgeBg: 'bg-[#FF5A1F]',
      icon: <Users className="w-7 h-7 text-white" strokeWidth={2.2} />,
      action: () => navigate('/contestants')
    },
    {
      id: 'where-to-vote',
      title: 'Where to Vote in Person',
      badgeBg: 'bg-[#0B66FF]',
      icon: <MapPin className="w-7 h-7 text-white" strokeWidth={2.2} />,
      action: () => navigate('/where-to-vote')
    },
    {
      id: 'news-releases',
      title: 'News & Press Releases',
      badgeBg: 'bg-[#12B76A]',
      icon: <Newspaper className="w-7 h-7 text-white" strokeWidth={2.2} />,
      action: () => navigate('/news-and-press')
    }
  ];

  return (
    <div className="w-full bg-[#f8fafc] text-slate-900 pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10">
        
        {/* Active Election Status Banner */}
        <FadeIn immediate y={10}>
        {activeElection ? (
          <div className="mb-8 p-5 sm:p-6 rounded-[var(--radius-card)] bg-white border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
                {activeElection?.title}
              </h1>
              <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                {activeElection.description || 'Annual general election for the executive council of NACOS FUTO.'}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/vote')}
                className="px-5 py-2.5 rounded-[var(--radius-button)] text-xs font-bold bg-[#138601] hover:bg-[#0f6c01] text-white shadow-xs transition-colors cursor-pointer"
              >
                Vote Now
              </button>
            </div>
          </div>
        ) : (
          <div className="mb-8 p-6 rounded-[var(--radius-card)] bg-white border border-slate-200 shadow-2xs text-center space-y-2">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
              No active election currently
            </h1>
            <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
              NACOS ISEC has not opened an active voting session. Election details will appear here once published.
            </p>
          </div>
        )}
        </FadeIn>

        {/* ── Responsive 8-Card Grid Layout ── */}
        <Stagger immediate stagger={0.04} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {cards.map((card) => (
            <StaggerItem key={card.id}>
            <button
              type="button"
              onClick={card.action}
              className="w-full h-full relative bg-white border border-slate-200 hover:border-[#138601] rounded-[var(--radius-card)] p-6 sm:p-8 flex flex-col items-center justify-center text-center gap-4 transition-all shadow-xs hover:shadow-md group cursor-pointer"
            >
              {/* Number Tag strictly for Cards 1, 2, and 3 */}
              {card.step && (
                <div className="absolute top-3 left-3 w-6 h-6 rounded-[var(--radius-control)] bg-[#138601] text-white font-mono font-bold text-xs flex items-center justify-center shadow-2xs">
                  {card.step}
                </div>
              )}

              <div
                className={`w-16 h-16 aspect-square rounded-[18px] ${card.badgeBg} flex items-center justify-center shadow-sm transition-transform group-hover:scale-105 shrink-0`}
              >
                {card.icon}
              </div>
              <span className="text-xs sm:text-sm font-bold text-slate-800 group-hover:text-[#138601] transition-colors leading-snug">
                {card.title}
              </span>
            </button>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </div>
  );
}

