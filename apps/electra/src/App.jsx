import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { resolveElectraSeo, applySeoMetadata } from '@nacos/config/seo';
import ElectraNavbar from './components/ElectraNavbar';
import ManifestoModal from './components/ManifestoModal';
import BallotVotingModal from './components/BallotVotingModal';
import ElectraHome from './pages/ElectraHome';

const AccreditationPage = lazy(() => import('./pages/AccreditationPage'));
const ContestantsPage = lazy(() => import('./pages/ContestantsPage'));
const ManifestosPage = lazy(() => import('./pages/ManifestosPage'));
const LiveResultsPage = lazy(() => import('./pages/LiveResultsPage'));
const GuidelinesPage = lazy(() => import('./pages/GuidelinesPage'));
const VoteNowPage = lazy(() => import('./pages/VoteNowPage'));
const InPersonVotingPage = lazy(() => import('./pages/InPersonVotingPage'));
const NewsPressPage = lazy(() => import('./pages/NewsPressPage'));

const ElectraPageLoader = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="w-8 h-8 rounded-full border-2 border-[#684BFD] border-t-transparent animate-spin" />
  </div>
);
import { 
  getActiveElection, 
  fetchLiveElectraData, 
} from '@nacos/supabase/electraService';
import { getAppUrls } from '@nacos/config/urls';
import { NacosAnimationProvider, PageTransition } from '@nacos/animations';
import { Vote, ShieldCheck, Lock, CheckCircle2, ChevronRight } from 'lucide-react';

const VOTER_SESSION_KEY = 'nacos_electra_voter_session';
const VOTING_TOKEN_KEY = 'nacos_electra_voting_token';

export class ElectraErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Electra ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-white border border-[#DDD6FE] rounded-3xl p-8 text-center space-y-5 shadow-xl">
            <div className="w-14 h-14 rounded-2xl bg-[#684BFD]/10 text-[#684BFD] border border-[#DDD6FE] flex items-center justify-center mx-auto text-2xl font-black">
              !
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-black text-slate-900 font-display">Electra Ballot Engine</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {this.state.error?.message || 'A render issue occurred while loading election data.'}
              </p>
            </div>
            <div className="pt-2 flex gap-3 justify-center">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.reload();
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#684BFD] hover:bg-[#5537F8] text-white transition-colors cursor-pointer shadow-md shadow-[#684BFD]/25"
              >
                Reload Polls
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('nacos_electra_elections_db');
                    localStorage.removeItem('nacos_electra_posts_db');
                    localStorage.removeItem('nacos_electra_contestants_db');
                  } catch { /* ignore */ }
                  window.location.href = '/electra';
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
              >
                Reset Cache & Return
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ElectraSEOHandler({ election }) {
  const location = useLocation();

  useEffect(() => {
    const seo = resolveElectraSeo(location.pathname, { election });
    applySeoMetadata(seo);
  }, [location.pathname, election]);

  return null;
}

export default function App() {
  const navigate = useNavigate();
  const _urls = getAppUrls();
  const [election, setElection] = useState(() => getActiveElection());
  const [voter, setVoter] = useState(() => {
    try {
      const saved = localStorage.getItem(VOTER_SESSION_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [votingSessionToken, setVotingSessionToken] = useState(() => {
    try {
      return localStorage.getItem(VOTING_TOKEN_KEY) || null;
    } catch {
      return null;
    }
  });

  const [isManifestoOpen, setIsManifestoOpen] = useState(false);
  const [activeManifestoCandidate, setActiveManifestoCandidate] = useState(null);
  const [isBallotOpen, setIsBallotOpen] = useState(false);
  const [targetCandidate, setTargetCandidate] = useState(null);

  // Sync Supabase live election data on mount
  useEffect(() => {
    fetchLiveElectraData().then(({ election: liveEl }) => {
      if (liveEl) setElection(liveEl);
    }).catch(console.error);

    const handleElectionUpdate = () => {
      setElection(getActiveElection());
    };
    window.addEventListener('nacos_electra_election_updated', handleElectionUpdate);
    return () => {
      window.removeEventListener('nacos_electra_election_updated', handleElectionUpdate);
    };
  }, []);

  const handleConnectVoter = (voterData, token = null) => {
    setVoter(voterData);
    if (token) setVotingSessionToken(token);
    try {
      localStorage.setItem(VOTER_SESSION_KEY, JSON.stringify(voterData));
      if (token) localStorage.setItem(VOTING_TOKEN_KEY, token);
    } catch { /* ignore */ }
  };

  const handleDisconnectVoter = () => {
    setVoter(null);
    setVotingSessionToken(null);
    try {
      localStorage.removeItem(VOTER_SESSION_KEY);
      localStorage.removeItem(VOTING_TOKEN_KEY);
    } catch { /* ignore */ }
  };

  const handleOpenManifesto = (contestant) => {
    setActiveManifestoCandidate(contestant);
    setIsManifestoOpen(true);
  };

  const handleOpenBallot = (candidate = null) => {
    setTargetCandidate(candidate);
    setIsBallotOpen(true);
  };

  const renderHome = () => (
    <ElectraHome
      election={election}
      onOpenBallot={handleOpenBallot}
      onOpenManifesto={handleOpenManifesto}
      onRequireConnect={() => navigate('/accreditation')}
    />
  );

  const renderContestants = () => (
    <ContestantsPage
      onOpenBallot={handleOpenBallot}
      onOpenManifesto={handleOpenManifesto}
    />
  );

  const renderManifestos = () => (
    <ManifestosPage
      onOpenManifesto={handleOpenManifesto}
      onOpenBallot={handleOpenBallot}
    />
  );

  return (
    <NacosAnimationProvider portal="electra">
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col font-sans selection:bg-[#138601] selection:text-white">
      <ElectraSEOHandler election={election} />
      {/* Top Navbar */}
      <ElectraNavbar
        voter={voter}
        onOpenConnect={() => navigate('/accreditation')}
        onDisconnect={handleDisconnectVoter}
      />

      {/* Main Page Content */}
      <main className="flex-1">
        <PageTransition portal="electra">
        <Suspense fallback={<ElectraPageLoader />}>
        <Routes>
          <Route path="/" element={renderHome()} />
          <Route path="/electra" element={renderHome()} />
          <Route path="/accreditation" element={<AccreditationPage voter={voter} onConnectVoter={handleConnectVoter} election={election} />} />
          <Route path="/accreditation/:stepId" element={<AccreditationPage voter={voter} onConnectVoter={handleConnectVoter} election={election} />} />
          <Route path="/electra/accreditation" element={<AccreditationPage voter={voter} onConnectVoter={handleConnectVoter} election={election} />} />
          <Route path="/electra/accreditation/:stepId" element={<AccreditationPage voter={voter} onConnectVoter={handleConnectVoter} election={election} />} />
          <Route path="/accredit" element={<AccreditationPage voter={voter} onConnectVoter={handleConnectVoter} election={election} />} />
          <Route path="/accredit/:stepId" element={<AccreditationPage voter={voter} onConnectVoter={handleConnectVoter} election={election} />} />
          <Route path="/contestants" element={renderContestants()} />
          <Route path="/electra/contestants" element={renderContestants()} />
          <Route path="/candidates" element={renderContestants()} />
          <Route path="/electra/candidates" element={renderContestants()} />
          <Route path="/manifestos" element={renderManifestos()} />
          <Route path="/electra/manifestos" element={renderManifestos()} />
          <Route path="/results" element={<LiveResultsPage />} />
          <Route path="/electra/results" element={<LiveResultsPage />} />
          <Route path="/vote" element={<VoteNowPage voter={voter} votingSessionToken={votingSessionToken} onConnectVoter={handleConnectVoter} onOpenAccreditation={() => navigate('/accreditation')} />} />
          <Route path="/electra/vote" element={<VoteNowPage voter={voter} votingSessionToken={votingSessionToken} onConnectVoter={handleConnectVoter} onOpenAccreditation={() => navigate('/accreditation')} />} />
          <Route path="/ballot" element={<VoteNowPage voter={voter} votingSessionToken={votingSessionToken} onConnectVoter={handleConnectVoter} onOpenAccreditation={() => navigate('/accreditation')} />} />
          <Route path="/electra/ballot" element={<VoteNowPage voter={voter} votingSessionToken={votingSessionToken} onConnectVoter={handleConnectVoter} onOpenAccreditation={() => navigate('/accreditation')} />} />
          <Route path="/guidelines" element={<GuidelinesPage />} />
          <Route path="/electra/guidelines" element={<GuidelinesPage />} />
          <Route path="/how-to-vote" element={<GuidelinesPage />} />
          <Route path="/electra/how-to-vote" element={<GuidelinesPage />} />
          <Route path="/where-to-vote" element={<InPersonVotingPage />} />
          <Route path="/electra/where-to-vote" element={<InPersonVotingPage />} />
          <Route path="/in-person-voting" element={<InPersonVotingPage />} />
          <Route path="/electra/in-person-voting" element={<InPersonVotingPage />} />
          <Route path="/news-and-press" element={<NewsPressPage />} />
          <Route path="/electra/news-and-press" element={<NewsPressPage />} />
          <Route path="/news" element={<NewsPressPage />} />
          <Route path="/electra/news" element={<NewsPressPage />} />
          <Route path="*" element={renderHome()} />
        </Routes>
        </Suspense>
        </PageTransition>
      </main>

      {/* Global Modals */}
      <ManifestoModal
        contestant={activeManifestoCandidate}
        isOpen={isManifestoOpen}
        onClose={() => {
          setIsManifestoOpen(false);
          setActiveManifestoCandidate(null);
        }}
        onSelectVote={(candidate) => {
          setIsManifestoOpen(false);
          handleOpenBallot(candidate);
        }}
      />

      <BallotVotingModal
        isOpen={isBallotOpen}
        onClose={() => {
          setIsBallotOpen(false);
          setTargetCandidate(null);
        }}
        voter={voter}
        targetCandidate={targetCandidate}
        onRequireConnect={() => {
          setIsBallotOpen(false);
          navigate('/accreditation');
        }}
        onVoteCastSuccess={() => {}}
      />
    </div>
    </NacosAnimationProvider>
  );
}
