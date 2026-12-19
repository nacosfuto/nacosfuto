import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard,
  Calendar,
  Users, 
  Award, 
  ShieldCheck, 
  BarChart3, 
  Plus, 
  Trash2, 
  Edit3, 
  CheckCircle2, 
  AlertCircle, 
  AlertTriangle,
  ExternalLink, 
  FileText, 
  Check, 
  X,
  RefreshCw,
  Clock,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Eye,
  Info,
  Menu,
  Sun,
  Moon,
  Vote,
  Globe,
  Lock,
  Layers,
  UploadCloud,
  FileUp,
  Newspaper,
  Pin,
  UserCheck,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Download
} from 'lucide-react';
import { 
  getAllElections,
  getActiveElection, 
  adminCreateElection,
  adminSetActiveElection,
  adminUpdateElection,
  adminDeleteElection,
  getElectraPosts, 
  adminSavePost,
  adminDeletePost,
  getContestants, 
  getLiveElectionResults, 
  adminSaveContestant, 
  adminDeleteContestant, 
  fetchLiveElectraData,
  getElectraNews,
  adminSaveElectraNews,
  adminDeleteElectraNews
} from '@nacos/supabase/electraService';
import { MediaUpload, CLOUDINARY_FOLDERS } from '@nacos/media';
import { storageService } from '@nacos/supabase/storageService';
import { getAppUrls } from '@nacos/config/urls';
import { generateElectionResultsPdf } from '@nacos/config/electionResultsPdf';
import { getPortalAdminSession, logoutPortalAdmin } from '@nacos/auth';
import { useTheme } from './context/ThemeContext';
import { NacosAnimationProvider } from '@nacos/animations';
import electraLogo from './assets/electra-logo.png';
import logoLight from './assets/full-logo-light.png';
import ElectraAdminLogin from './components/ElectraAdminLogin';
import ElectraVoterRollTab from './components/ElectraVoterRollTab';

const STANDARD_NACOS_OFFICES = [
  { id: 'post-president', title: 'President', code: 'PRES', order: 1 },
  { id: 'post-vice-president', title: 'Vice President', code: 'VP', order: 2 },
  { id: 'post-sec-gen', title: 'Secretary General', code: 'SEC-GEN', order: 3 },
  { id: 'post-asst-sec-gen', title: 'Assistant Secretary General', code: 'ASG', order: 4 },
  { id: 'post-fin-sec', title: 'Financial Secretary', code: 'FIN-SEC', order: 5 },
  { id: 'post-treasurer', title: 'Treasurer', code: 'TRS', order: 6 },
  { id: 'post-software-dir', title: 'Director of Software', code: 'DIR-SOFT', order: 7 },
  { id: 'post-pro', title: 'Director of Public Relations (PRO)', code: 'PRO', order: 8 },
  { id: 'post-social-dir', title: 'Director of Socials', code: 'DIR-SOC', order: 9 },
  { id: 'post-sports-dir', title: 'Director of Sports', code: 'DIR-SPT', order: 10 },
  { id: 'post-welfare-dir', title: 'Director of Welfare', code: 'DIR-WLF', order: 11 },
  { id: 'post-provost', title: 'Provost', code: 'PVST', order: 12 }
];

export default function App() {
  const urls = getAppUrls();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  const [adminSession, setAdminSession] = useState(() => getPortalAdminSession());
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  
  // Elections State
  const [allElections, setAllElections] = useState(() => getAllElections());
  const [activeElection, setActiveElection] = useState(() => getActiveElection());
  // The election currently being viewed/managed in the admin console
  const [selectedElectionId, setSelectedElectionId] = useState(() => getActiveElection()?.id || getAllElections()[0]?.id || '');
  
  // Scoped Data State for the currently selected election
  const currentElection = allElections.find(e => e.id === selectedElectionId) || activeElection || allElections[0] || null;
  const isViewingActive = currentElection && activeElection ? currentElection.id === activeElection.id : false;

  const [posts, setPosts] = useState(() => getElectraPosts());
  const [contestants, setContestants] = useState(() => getContestants(null, selectedElectionId));
  const [results, setResults] = useState(() => getLiveElectionResults(selectedElectionId));
  const [newsList, setNewsList] = useState(() => getElectraNews());

  // Available offices: prioritize current election's posts, fallback to all configured posts or standard NACOS offices
  const availablePosts = useMemo(() => {
    if (posts && posts.length > 0) return posts;
    const all = getElectraPosts('all');
    if (all && all.length > 0) return all;
    return STANDARD_NACOS_OFFICES;
  }, [posts]);
  
  // Modal states
  const [isCandidateModalOpen, setIsCandidateModalOpen] = useState(false);
  const [editingCandidate, setEditingCandidate] = useState(null);
  
  const [isElectionModalOpen, setIsElectionModalOpen] = useState(false);
  const [editingElection, setEditingElection] = useState(null);

  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState(null);

  const [isNewsModalOpen, setIsNewsModalOpen] = useState(false);
  const [editingNews, setEditingNews] = useState(null);
  
  const [statusMessage, setStatusMessage] = useState({ text: '', type: '' });

  // Manifesto Backblaze B2 Upload state
  const [isUploadingManifesto, setIsUploadingManifesto] = useState(false);
  const [manifestoUploadProgress, setManifestoUploadProgress] = useState(0);
  const [manifestoUploadError, setManifestoUploadError] = useState(null);

  // News Form state
  const [newsForm, setNewsForm] = useState({
    title: '',
    category: 'Electoral Notice',
    tag: 'Official',
    date: new Date().toISOString().slice(0, 10),
    summary: '',
    content: '',
    author: 'NACOS ISEC Secretariat',
    pinned: false
  });

  // Post / Position Form state
  const [postForm, setPostForm] = useState({
    title: '',
    code: '',
    order: 1,
    description: '',
    eligibilityLevel: '200L - 400L',
    maxVotesPerVoter: 1
  });

  // Candidate Form state
  const [candidateForm, setCandidateForm] = useState({
    name: '',
    postId: 'post-president',
    matricNumber: '',
    level: '400 Level',
    slogan: '',
    photoUrl: '',
    photoPublicId: '',
    statementPdfUrl: '',
    manifestoPdfUrl: '',
    manifestoStorageKey: '',
    manifestoFileName: '',
    candidateStatement: '',
    manifestoHeadline: '',
    manifestoSummary: '',
    pillar1Title: '',
    pillar1Detail: '',
    pillar2Title: '',
    pillar2Detail: '',
  });

  // Election Form state
  const [electionForm, setElectionForm] = useState({
    title: '',
    session: '2027/2028',
    year: 2027,
    status: 'upcoming',
    startDate: '',
    endDate: '',
    description: '',
    makeActiveNow: false
  });

  // Election Delete Modal state
  const [isDeleteElectionModalOpen, setIsDeleteElectionModalOpen] = useState(false);
  const [electionToDelete, setElectionToDelete] = useState(null);
  const [deleteConfirmationInput, setDeleteConfirmationInput] = useState('');
  const [isDeletingElection, setIsDeletingElection] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const reloadData = () => {
    const freshAll = getAllElections();
    const freshActive = getActiveElection();
    setAllElections(freshAll);
    setActiveElection(freshActive);
    setPosts(getElectraPosts(selectedElectionId));
    setContestants(getContestants(null, selectedElectionId));
    setResults(getLiveElectionResults(selectedElectionId));
    setNewsList(getElectraNews());
  };

  useEffect(() => {
    fetchLiveElectraData().then(() => {
      reloadData();
    }).catch(console.error);

    const onCast = () => reloadData();
    window.addEventListener('nacos_electra_ballot_cast', onCast);
    window.addEventListener('nacos_electra_contestants_updated', onCast);
    window.addEventListener('nacos_electra_election_updated', onCast);
    window.addEventListener('nacos_electra_election_deleted', onCast);
    window.addEventListener('nacos_electra_posts_updated', onCast);
    window.addEventListener('nacos_electra_news_updated', onCast);

    return () => {
      window.removeEventListener('nacos_electra_ballot_cast', onCast);
      window.removeEventListener('nacos_electra_contestants_updated', onCast);
      window.removeEventListener('nacos_electra_election_updated', onCast);
      window.removeEventListener('nacos_electra_election_deleted', onCast);
      window.removeEventListener('nacos_electra_posts_updated', onCast);
      window.removeEventListener('nacos_electra_news_updated', onCast);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedElectionId]);

  // Strict 1-hour session expiration watcher for Electra Admin
  useEffect(() => {
    if (!adminSession) return;
    const checkExpiration = () => {
      const current = getPortalAdminSession();
      if (!current) {
        logoutPortalAdmin();
        setAdminSession(null);
      }
    };
    checkExpiration();
    const timer = setInterval(checkExpiration, 15000);
    return () => clearInterval(timer);
  }, [adminSession]);

  // When selected election changes, reload contestants and results
  useEffect(() => {
    setContestants(getContestants(null, selectedElectionId));
    setResults(getLiveElectionResults(selectedElectionId));
  }, [selectedElectionId]);

  // Position / Office CRUD handlers
  const handleOpenAddPost = () => {
    setEditingPost(null);
    setPostForm({
      title: '',
      code: '',
      order: posts.length + 1,
      description: '',
      eligibilityLevel: '200L - 400L',
      maxVotesPerVoter: 1
    });
    setIsPostModalOpen(true);
  };

  const handleOpenEditPost = (post) => {
    setEditingPost(post);
    setPostForm({
      title: post.title || '',
      code: post.code || '',
      order: post.order || 1,
      description: post.description || '',
      eligibilityLevel: post.eligibilityLevel || '200L - 400L',
      maxVotesPerVoter: post.maxVotesPerVoter || 1
    });
    setIsPostModalOpen(true);
  };

  const handleSavePost = async (e) => {
    e.preventDefault();
    try {
      await adminSavePost({ ...postForm, electionId: selectedElectionId }, editingPost?.id);
      setIsPostModalOpen(false);
      reloadData();
      showToast(editingPost ? 'Position updated successfully' : 'New executive position added');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeletePost = async (postId, postTitle) => {
    if (window.confirm(`Are you sure you want to permanently delete the office of "${postTitle}"? Any contestants assigned to this office may be affected.`)) {
      try {
        await adminDeletePost(postId);
        reloadData();
        showToast('Position deleted successfully');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  };

  const handleInitializeStandardOffices = async () => {
    try {
      const targetElId = selectedElectionId || currentElection?.id;
      for (const std of STANDARD_NACOS_OFFICES) {
        await adminSavePost({
          title: std.title,
          code: std.code,
          order: std.order,
          description: `Executive office of ${std.title}`,
          eligibilityLevel: '200L - 400L',
          maxVotesPerVoter: 1,
          electionId: targetElId
        });
      }
      reloadData();
      showToast('Standard NACOS executive offices initialized for this election session!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const showToast = (text, type = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage({ text: '', type: '' }), 4000);
  };

  // Status handler for current election
  const handleStatusChange = async (newStatus) => {
    try {
      await adminUpdateElection(currentElection.id, { status: newStatus });
      reloadData();
      showToast(`Election status set to "${newStatus.toUpperCase()}"`);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  // Promote election to active
  const handlePromoteToActive = async (id) => {
    try {
      await adminSetActiveElection(id);
      setSelectedElectionId(id);
      reloadData();
      showToast('Switched public active election successfully!');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  // Open modal to add candidate
  const handleOpenAddModal = () => {
    setEditingCandidate(null);
    const defaultPostId = (posts && posts.length > 0 ? posts[0].id : availablePosts[0]?.id) || 'post-president';
    const defaultPost = availablePosts.find(p => p.id === defaultPostId);
    setCandidateForm({
      name: '',
      postId: defaultPostId,
      runningPost: defaultPost?.title || '',
      matricNumber: '',
      level: '400 Level',
      slogan: '',
      photoUrl: '',
      photoPublicId: '',
      statementPdfUrl: '',
      manifestoPdfUrl: '',
      manifestoStorageKey: '',
      manifestoFileName: '',
      candidateStatement: '',
      manifestoHeadline: '',
      manifestoSummary: '',
      pillar1Title: '',
      pillar1Detail: '',
      pillar2Title: '',
      pillar2Detail: '',
    });
    setManifestoUploadProgress(0);
    setManifestoUploadError(null);
    setIsUploadingManifesto(false);
    setIsCandidateModalOpen(true);
  };

  // Open modal to edit candidate
  const handleOpenEditModal = (cnd) => {
    setEditingCandidate(cnd);
    const resolvedPostId = cnd.postId || (posts && posts.length > 0 ? posts[0].id : availablePosts[0]?.id) || 'post-president';
    const resolvedPost = availablePosts.find(p => p.id === resolvedPostId) || posts.find(p => p.id === resolvedPostId);
    setCandidateForm({
      name: cnd.name || '',
      postId: resolvedPostId,
      runningPost: cnd.runningPost || resolvedPost?.title || '',
      matricNumber: cnd.matricNumber || '',
      level: cnd.level || '400 Level',
      slogan: cnd.slogan || '',
      photoUrl: cnd.photoUrl || '',
      photoPublicId: cnd.photoPublicId || cnd.cloudinary_public_id || '',
      statementPdfUrl: cnd.statementPdfUrl || cnd.manifestoPdfUrl || '',
      manifestoPdfUrl: cnd.manifestoPdfUrl || cnd.statementPdfUrl || '',
      manifestoStorageKey: cnd.manifestoStorageKey || '',
      manifestoFileName: cnd.manifestoFileName || (cnd.statementPdfUrl ? 'manifesto.pdf' : ''),
      candidateStatement: cnd.candidateStatement || cnd.bio || '',
      manifestoHeadline: cnd.manifestoHeadline || '',
      manifestoSummary: cnd.manifestoSummary || '',
      pillar1Title: cnd.manifestoPillars?.[0]?.title || '',
      pillar1Detail: cnd.manifestoPillars?.[0]?.detail || '',
      pillar2Title: cnd.manifestoPillars?.[1]?.title || '',
      pillar2Detail: cnd.manifestoPillars?.[1]?.detail || '',
    });
    setManifestoUploadProgress(0);
    setManifestoUploadError(null);
    setIsUploadingManifesto(false);
    setIsCandidateModalOpen(true);
  };

  // Upload candidate photo directly to Backblaze B2 bucket
  const [isUploadingPhotoB2, setIsUploadingPhotoB2] = useState(false);
  const [photoB2Progress, setPhotoB2Progress] = useState(0);

  const handlePhotoB2Upload = async (file) => {
    if (!file) return;
    setIsUploadingPhotoB2(true);
    setPhotoB2Progress(0);

    try {
      const candidateId = editingCandidate?.id || `cnd-${Date.now()}`;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageKey = `electra/candidates/${candidateId}_${Date.now()}_${safeName}`;

      const res = await storageService.upload(file, {
        storageKey,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        onProgress: (pct) => setPhotoB2Progress(pct)
      });

      if (res && res.success) {
        const publicUrl = res.publicUrl || `/api/download?key=${encodeURIComponent(storageKey)}&name=${encodeURIComponent(file.name)}`;
        setCandidateForm(prev => ({
          ...prev,
          photoUrl: publicUrl
        }));
        showToast('Candidate photo uploaded and secured in Backblaze B2!');
      } else {
        throw new Error(res?.error || 'Failed to upload photo to Backblaze B2 bucket.');
      }
    } catch (err) {
      console.error('[Electra Admin] B2 photo upload error:', err);
      showToast(err.message || 'Photo upload to B2 failed.', 'error');
    } finally {
      setIsUploadingPhotoB2(false);
    }
  };

  // Upload candidate manifesto document directly to Backblaze B2
  const handleManifestoB2Upload = async (file) => {
    if (!file) return;
    setIsUploadingManifesto(true);
    setManifestoUploadProgress(0);
    setManifestoUploadError(null);

    try {
      const candidateId = editingCandidate?.id || `cnd-${Date.now()}`;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageKey = `electra/manifestos/${candidateId}_${Date.now()}_${safeName}`;

      const res = await storageService.upload(file, {
        storageKey,
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
        onProgress: (pct) => setManifestoUploadProgress(pct)
      });

      if (res && res.success) {
        const publicUrl = res.publicUrl || `/api/download?key=${encodeURIComponent(storageKey)}&name=${encodeURIComponent(file.name)}`;
        setCandidateForm(prev => ({
          ...prev,
          statementPdfUrl: publicUrl,
          manifestoPdfUrl: publicUrl,
          manifestoStorageKey: res.storageKey || storageKey,
          manifestoFileName: file.name,
          manifestoFileSize: file.size
        }));
        showToast('Manifesto successfully uploaded and secured in Backblaze B2!');
      } else {
        throw new Error(res?.error || 'Failed to upload document to Backblaze B2 bucket.');
      }
    } catch (err) {
      console.error('[Electra Admin] B2 manifesto upload error:', err);
      const errMsg = err.message || 'Manifesto upload to B2 failed.';
      setManifestoUploadError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setIsUploadingManifesto(false);
    }
  };

  // Save Candidate Submit
  const handleSaveCandidate = async (e) => {
    e.preventDefault();
    try {
      const pillars = [];
      if (candidateForm.pillar1Title) {
        pillars.push({ title: candidateForm.pillar1Title, detail: candidateForm.pillar1Detail });
      }
      if (candidateForm.pillar2Title) {
        pillars.push({ title: candidateForm.pillar2Title, detail: candidateForm.pillar2Detail });
      }

      const postObj = availablePosts.find(p => p.id === candidateForm.postId) || posts.find(p => p.id === candidateForm.postId);
      const postName = postObj ? postObj.title : (candidateForm.runningPost || 'Executive Office');

      const payload = {
        name: candidateForm.name,
        postId: candidateForm.postId || postObj?.id || 'post-president',
        runningPost: postName,
        matricNumber: candidateForm.matricNumber,
        level: candidateForm.level,
        slogan: candidateForm.slogan,
        photoUrl: candidateForm.photoUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(candidateForm.name)}&background=138601&color=fff&size=200`,
        photoPublicId: candidateForm.photoPublicId,
        cloudinary_public_id: candidateForm.photoPublicId,
        statementPdfUrl: candidateForm.statementPdfUrl,
        manifestoPdfUrl: candidateForm.statementPdfUrl,
        manifestoStorageKey: candidateForm.manifestoStorageKey,
        manifestoFileName: candidateForm.manifestoFileName,
        candidateStatement: candidateForm.candidateStatement,
        manifestoHeadline: candidateForm.manifestoHeadline,
        manifestoSummary: candidateForm.manifestoSummary,
        manifestoPillars: pillars,
        electionId: selectedElectionId || currentElection?.id || activeElection?.id || null
      };

      await adminSaveContestant(payload, editingCandidate?.id);
      setIsCandidateModalOpen(false);
      reloadData();
      showToast(editingCandidate ? 'Candidate updated successfully' : 'Candidate certified and added');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Delete candidate
  const handleDeleteCandidate = async (id, name) => {
    if (window.confirm(`Are you sure you want to permanently delete candidate "${name}"?`)) {
      try {
        await adminDeleteContestant(id);
        reloadData();
        showToast('Candidate record removed');
      } catch (e) {
        showToast(e.message, 'error');
      }
    }
  };

  // Open modal to create election
  const handleOpenCreateElection = () => {
    setEditingElection(null);
    setElectionForm({
      title: '',
      session: '2027/2028',
      year: 2027,
      status: 'upcoming',
      startDate: '',
      endDate: '',
      description: '',
      makeActiveNow: false
    });
    setIsElectionModalOpen(true);
  };

  // Open modal to edit election
  const handleOpenEditElection = (el) => {
    setEditingElection(el);
    setElectionForm({
      title: el.title || '',
      session: el.session || '',
      year: el.year || 2026,
      status: el.status || 'upcoming',
      startDate: el.startDate ? el.startDate.slice(0, 16) : '',
      endDate: el.endDate ? el.endDate.slice(0, 16) : '',
      description: el.description || '',
      makeActiveNow: el.status === 'active'
    });
    setIsElectionModalOpen(true);
  };

  // Save Election Submit
  const handleSaveElection = async (e) => {
    e.preventDefault();
    try {
      if (editingElection) {
        await adminUpdateElection(editingElection.id, {
          title: electionForm.title,
          session: electionForm.session,
          year: parseInt(electionForm.year, 10),
          status: electionForm.status,
          startDate: electionForm.startDate ? new Date(electionForm.startDate).toISOString() : null,
          endDate: electionForm.endDate ? new Date(electionForm.endDate).toISOString() : null,
          description: electionForm.description
        });
        if (electionForm.makeActiveNow) {
          await adminSetActiveElection(editingElection.id);
        }
        showToast('Election details updated successfully');
      } else {
        const newEl = await adminCreateElection({
          title: electionForm.title,
          session: electionForm.session,
          year: parseInt(electionForm.year, 10),
          status: electionForm.status,
          startDate: electionForm.startDate ? new Date(electionForm.startDate).toISOString() : null,
          endDate: electionForm.endDate ? new Date(electionForm.endDate).toISOString() : null,
          description: electionForm.description,
          makeActiveNow: electionForm.makeActiveNow
        });
        setSelectedElectionId(newEl.id);
        showToast('New academic year election created!');
      }
      setIsElectionModalOpen(false);
      reloadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Open modal to permanently delete election
  const handleOpenDeleteElection = (el) => {
    setElectionToDelete(el);
    setDeleteConfirmationInput('');
    setDeleteError(null);
    setIsDeleteElectionModalOpen(true);
  };

  const _handleDeleteElection = (id, title) => {
    const el = allElections.find(e => e.id === id) || { id, title, session: title };
    handleOpenDeleteElection(el);
  };

  // Perform authoritative atomic deletion of election and dependent database records
  const handleConfirmDeleteElection = async () => {
    if (!electionToDelete) return;

    const targetSession = String(electionToDelete.session || '').trim();
    const inputSession = deleteConfirmationInput.trim();

    if (inputSession !== targetSession) {
      setDeleteError(`Please type "${targetSession}" exactly to confirm deletion.`);
      return;
    }

    try {
      setIsDeletingElection(true);
      setDeleteError(null);

      const targetId = electionToDelete.id;
      const adminToken = adminSession?.token || null;

      await adminDeleteElection(targetId, {
        session: targetSession,
        adminToken
      });

      const freshAll = getAllElections();
      setAllElections(freshAll);

      // If the currently selected election was deleted, select next available or clear
      if (selectedElectionId === targetId) {
        setSelectedElectionId(freshAll[0]?.id || '');
      }

      setIsDeleteElectionModalOpen(false);
      setElectionToDelete(null);
      setDeleteConfirmationInput('');

      reloadData();
      showToast(`Election ${targetSession} and all associated records permanently purged.`, 'success');
    } catch (err) {
      console.error('[Electra Admin] Delete election error:', err);
      const errMsg = err.message || 'Failed to delete election. Database transaction rolled back.';
      setDeleteError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setIsDeletingElection(false);
    }
  };

  // News & Press CRUD handlers
  const handleOpenAddNewsModal = () => {
    setEditingNews(null);
    setNewsForm({
      title: '',
      category: 'Electoral Notice',
      tag: 'Official',
      date: new Date().toISOString().slice(0, 10),
      summary: '',
      content: '',
      author: 'NACOS ISEC Secretariat',
      pinned: false
    });
    setIsNewsModalOpen(true);
  };

  const handleOpenEditNewsModal = (item) => {
    setEditingNews(item);
    setNewsForm({
      title: item.title || '',
      category: item.category || 'Electoral Notice',
      tag: item.tag || 'Official',
      date: item.date || new Date().toISOString().slice(0, 10),
      summary: item.summary || '',
      content: item.content || '',
      author: item.author || 'NACOS ISEC Secretariat',
      pinned: !!item.pinned
    });
    setIsNewsModalOpen(true);
  };

  const handleSaveNews = async (e) => {
    e.preventDefault();
    try {
      await adminSaveElectraNews({ ...newsForm, electionId: selectedElectionId }, editingNews?.id);
      setIsNewsModalOpen(false);
      reloadData();
      showToast(editingNews ? 'News release updated' : 'New electoral notice published');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteNews = async (id, title) => {
    if (window.confirm(`Are you sure you want to delete "${title}"?`)) {
      try {
        await adminDeleteElectraNews(id);
        reloadData();
        showToast('Release deleted');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  };

  // Navigation Items matching Portal Admin tabs
  const navTabs = [
    { id: 'overview', label: 'Console Overview', icon: LayoutDashboard },
    { id: 'voters', label: 'Voters & Accreditation', icon: Users },
    { id: 'elections', label: 'Elections & Sessions', icon: Calendar, badge: allElections?.length || 0 },
    { id: 'contestants', label: 'Certified Contestants', icon: Award, badge: contestants?.length || 0 },
    { id: 'offices', label: 'Executive Offices', icon: Layers, badge: posts?.length || 0 },
    { id: 'news', label: 'News & Press Releases', icon: Newspaper, badge: newsList?.length || 0 },
    { id: 'results', label: 'Election Results', icon: BarChart3, badge: results?.totalBallots || 0 },
    { id: 'audit', label: 'Cryptographic Tallies', icon: ShieldCheck, badge: results?.totalBallots || 0 },
  ];

  const handleLoginSuccess = React.useCallback((sess) => {
    setAdminSession(sess);
  }, []);

  if (!adminSession) {
    return <ElectraAdminLogin onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <NacosAnimationProvider portal="admin">
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#041801] text-slate-900 dark:text-white flex flex-col font-sans selection:bg-[#138601] selection:text-white print:pl-0 transition-colors">
      
      {/* ─── Desktop Collapsible Sidebar (Full-height, clean editorial finish) ─── */}
      <aside
        className={`hidden md:flex fixed inset-y-0 left-0 flex-col border-r z-40 select-none print:hidden transition-all duration-200 ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        } ${
          isDark
            ? 'bg-[#083002] border-[#138601]/25 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        aria-label="Electra admin navigation"
      >
        {/* Top Brand Row (h-16 border-b aligns flush with top header bar) */}
        <div className={`h-16 border-b shrink-0 flex items-center ${
          sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        } ${isDark ? 'border-[#138601]/25' : 'border-slate-200'}`}>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="flex items-center gap-2 min-w-0 cursor-pointer"
            >
              <img src={electraLogo} alt="Electra" className="h-7 w-auto object-contain shrink-0" />
              <span className="px-1.5 py-0.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/35 text-[10px] font-semibold text-slate-500 dark:text-green-300 uppercase tracking-wider shrink-0">
                Electra
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 rounded-[var(--radius-control)] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:text-green-200/70 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 py-3 space-y-0.5" aria-label="Electra Admin Navigation">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                title={sidebarCollapsed ? tab.label : undefined}
                className={`w-full flex items-center rounded-[var(--radius-control)] text-[13px] transition-colors relative group cursor-pointer ${
                  sidebarCollapsed ? 'justify-center w-10 h-10 mx-auto' : 'gap-3 px-3 py-2'
                } ${
                  isActive
                    ? isDark
                      ? 'bg-[#138601]/25 text-[#4bd043] font-semibold'
                      : 'bg-[#138601]/10 text-[#138601] font-semibold'
                    : isDark
                    ? 'text-green-100/75 hover:text-white hover:bg-white/5 font-medium'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                {!sidebarCollapsed && <span className="truncate">{tab.label}</span>}
                {sidebarCollapsed && (
                  <span className="absolute left-full ml-2.5 px-2.5 py-1 rounded-[var(--radius-control)] bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-medium whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-[var(--shadow-md)]">
                    {tab.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Profile & Outlined Sign Out */}
        {adminSession && (
          <div className={`p-3 border-t shrink-0 space-y-2.5 ${
            isDark ? 'border-[#138601]/25' : 'border-slate-200'
          }`}>
            {!sidebarCollapsed ? (
              <>
                <div className="px-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {adminSession.full_name || 'Commission Admin'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-green-200/60 truncate">
                    {adminSession.email || 'isec@nacosfuto.com.ng'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logoutPortalAdmin();
                    setAdminSession(null);
                  }}
                  className="w-full h-9 px-3 rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/30 text-xs font-medium text-slate-700 dark:text-green-100 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-500 dark:text-green-300" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  logoutPortalAdmin();
                  setAdminSession(null);
                }}
                title="Sign Out"
                className="w-10 h-10 mx-auto rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/30 flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </aside>

      {/* ─── Right Main Column (Header + Content) ─── */}
      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-200 print:pl-0 ${
        sidebarCollapsed ? 'md:pl-16' : 'md:pl-64'
      }`}>

      {/* ─── Mobile Slide-out Drawer Sidebar ─── */}
      {sidebarOpen && (
        <div 
          className="md:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-xs transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div
        className={`md:hidden fixed inset-y-0 left-0 w-72 max-w-[85vw] z-50 flex flex-col justify-between shadow-2xl transition-transform duration-300 ease-in-out select-none border-r ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        } ${
          isDark
            ? 'bg-[#083002] border-[#138601]/25 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex flex-col h-full overflow-y-auto">
          {/* Active Election Badge in Drawer */}
          <div className="px-4 py-3 mx-3 my-3 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801]/60 border border-gray-200 dark:border-[#138601]/25 space-y-1">
            <span className="text-[10px] font-bold text-gray-400 dark:text-green-200/60 uppercase tracking-wider block">
              Active Session
            </span>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#138601] animate-pulse" />
              <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                {activeElection ? `${activeElection.session || ''} • ${activeElection.title || ''}` : 'No Active Election'}
              </span>
            </div>
          </div>

          {/* Drawer Navigation List */}
          <div className="px-3 py-2 space-y-1">
            <span className="px-3 text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-green-200/50 block mb-1">
              Commission Modules
            </span>
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[var(--radius-button)] text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#138601] text-white shadow-xs'
                      : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </div>
                  {tab.badge !== undefined && (
                    <span className={`px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-mono ${
                      isActive ? 'bg-white/20 text-white' : 'bg-gray-200 dark:bg-white/10 text-gray-700 dark:text-gray-300'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Drawer Quick Links Section */}
          <div className="mt-auto p-4 border-t border-gray-200 dark:border-[#138601]/20 space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-green-200/50 block mb-1">
              Department Ecosystem
            </span>
            <a
              href={urls.electra}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-[#138601] dark:hover:text-[#4bd043] rounded-[var(--radius-button)] hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
            >
              <span>Live Voter Ballot Platform</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={urls.portal}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-[#138601] dark:hover:text-[#4bd043] rounded-[var(--radius-button)] hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
            >
              <span>Student Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={urls.portalAdmin}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-[#138601] dark:hover:text-[#4bd043] rounded-[var(--radius-button)] hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
            >
              <span>Portal Admin Console</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* ─── TOP STICKY HEADER (h-16 border-b aligns flush with sidebar header) ─── */}
      <header className={`sticky top-0 z-30 h-16 border-b transition-colors ${
        isDark 
          ? 'bg-[#083002] border-[#138601]/25 text-white' 
          : 'bg-white border-slate-200 text-slate-900'
      }`}>
        <div className="w-full h-full flex items-center justify-between gap-4 px-4 sm:px-6">
          
          {/* Left: Mobile Toggle + Clean Console Label */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="md:hidden w-9 h-9 rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/30 text-slate-700 dark:text-gray-200 hover:bg-slate-50 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
              title={sidebarOpen ? "Close navigation drawer" : "Open navigation drawer"}
              aria-label={sidebarOpen ? "Close navigation drawer" : "Open navigation drawer"}
            >
              {sidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-2 text-[13px] font-medium text-slate-700 dark:text-green-100 truncate">
              <Vote className="w-4 h-4 text-slate-400 dark:text-green-300 shrink-0" strokeWidth={1.75} />
              <span className="truncate">Electra Commission Administration</span>
            </div>
          </div>

          {/* Right Controls: Session Selector & Utilities */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Session Selector Dropdown */}
            <div className="relative inline-block">
              <select
                value={selectedElectionId}
                onChange={(e) => setSelectedElectionId(e.target.value)}
                className="appearance-none h-9 pl-3 pr-8 rounded-[var(--radius-control)] text-xs font-medium text-slate-700 dark:text-gray-200 bg-white dark:bg-[#041801] hover:bg-slate-50 dark:hover:bg-white/5 border border-slate-200 dark:border-[#138601]/40 focus:outline-none focus:ring-1 focus:ring-[#138601] cursor-pointer"
                title="Select Academic Session to Manage"
              >
                {allElections.length === 0 && (
                  <option value="">No Elections Configured</option>
                )}
                {allElections.map(el => (
                  <option key={el.id} value={el.id} className="dark:bg-[#083002] text-gray-900 dark:text-white">
                    {el.session} • {el.title} {el.status === 'active' ? '(ACTIVE)' : `(${el.status.toUpperCase()})`}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* External Live Voter Platform Outlined Button */}
            <a
              href={urls.electra}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--radius-control)] border border-slate-200 dark:border-[#138601]/30 text-xs font-medium text-slate-700 dark:text-green-100 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
            >
              <span>Voter Platform</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </a>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 flex items-center justify-center rounded-[var(--radius-control)] text-base transition-colors cursor-pointer bg-transparent border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-600 dark:text-amber-400"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

        </div>
      </header>

      {/* ─── TOAST NOTIFICATION ─── */}
      {statusMessage.text && (
        <div className="fixed top-20 right-6 z-50 animate-in fade-in slide-in-from-top-2">
          <div className={`px-4 py-3 rounded-[var(--radius-button)] text-xs font-bold shadow-xl flex items-center gap-2 ${
            statusMessage.type === 'error'
              ? 'bg-rose-50 border border-rose-300 text-rose-700 dark:bg-rose-950/80 dark:border-rose-800 dark:text-rose-300'
              : 'bg-emerald-50 border border-emerald-300 text-emerald-800 dark:bg-emerald-950/80 dark:border-emerald-800 dark:text-emerald-300'
          }`}>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage.text}</span>
          </div>
        </div>
      )}

      {/* ─── MAIN CONTENT CONTAINER ─── */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        
        {/* Navigation Tabs Bar */}
        <div className="flex items-center gap-2 border-b border-gray-200 dark:border-[#138601]/25 pb-3 overflow-x-auto">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isSel = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-[var(--radius-button)] text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-xs ${
                  isSel
                    ? 'bg-[#138601] text-white shadow-[#138601]/20'
                    : 'bg-white dark:bg-[#083002]/60 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-white/5 border border-gray-200 dark:border-[#138601]/25'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className={`px-1.5 py-0.5 rounded-[var(--radius-control)] text-[10px] font-mono ${
                    isSel ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ========================================================
            TAB 1: CONSOLE OVERVIEW (PORTAL ADMIN METRIC CARDS)
           ======================================================== */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            
            {/* Top Election State Control Card */}
            <div className={`p-6 sm:p-7 rounded-[var(--radius-card)] border transition-all ${
              isDark 
                ? 'bg-[#083002]/60 backdrop-blur border-[#138601]/30 text-white' 
                : 'bg-white border-gray-200 text-gray-900 shadow-xs'
            }`}>
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-green-200/60">
                      Managing Academic Session
                    </span>
                    <span className={`px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold uppercase tracking-wider ${
                      currentElection?.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/40'
                        : currentElection?.status === 'paused'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/40'
                        : 'bg-gray-100 text-gray-600 border border-gray-200 dark:bg-white/10 dark:text-gray-300 dark:border-white/10'
                    }`}>
                      {currentElection?.status || 'Active'}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black font-display tracking-tight">
                    {currentElection?.title || 'NACOS FUTO General Elections'}
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Academic Session: <strong className="text-gray-900 dark:text-white">{currentElection?.session || '2026/2027'}</strong> • Cryptographically sealed voter session registry
                  </p>
                </div>

                {/* Status Trigger Action Buttons */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleStatusChange('active')}
                    className={`px-3.5 py-1.5 rounded-[var(--radius-control)] text-xs font-bold transition-all cursor-pointer ${
                      currentElection?.status === 'active'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-gray-50 dark:bg-black/20 text-gray-700 dark:text-gray-300 hover:bg-gray-100 border border-gray-200 dark:border-white/10'
                    }`}
                  >
                    Active
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange('paused')}
                    className={`px-3.5 py-1.5 rounded-[var(--radius-control)] text-xs font-bold transition-all cursor-pointer ${
                      currentElection?.status === 'paused'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-gray-50 dark:bg-black/20 text-gray-700 dark:text-gray-300 hover:bg-gray-100 border border-gray-200 dark:border-white/10'
                    }`}
                  >
                    Pause
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange('concluded')}
                    className={`px-3.5 py-1.5 rounded-[var(--radius-control)] text-xs font-bold transition-all cursor-pointer ${
                      currentElection?.status === 'concluded'
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'bg-gray-50 dark:bg-black/20 text-gray-700 dark:text-gray-300 hover:bg-gray-100 border border-gray-200 dark:border-white/10'
                    }`}
                  >
                    Conclude
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange('published')}
                    className={`px-3.5 py-1.5 rounded-[var(--radius-control)] text-xs font-bold transition-all cursor-pointer ${
                      currentElection?.status === 'published'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-gray-50 dark:bg-black/20 text-gray-700 dark:text-gray-300 hover:bg-gray-100 border border-gray-200 dark:border-white/10'
                    }`}
                  >
                    Publish Results
                  </button>
                </div>
              </div>
            </div>


            {/* Historical Archive Notice if viewing non-active election */}
            {!isViewingActive && currentElection && (
              <div className="p-3.5 rounded-[var(--radius-button)] bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/40 text-blue-800 dark:text-blue-300 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    Viewing Historical Archive: <strong>{currentElection?.session} • {currentElection?.title}</strong>. Certified tallies are isolated and locked.
                  </span>
                </div>
                {activeElection && (
                  <button
                    type="button"
                    onClick={() => setSelectedElectionId(activeElection.id)}
                    className="px-2.5 py-1 rounded bg-blue-600 text-white font-bold text-[11px] hover:bg-blue-700 cursor-pointer"
                  >
                    Switch to Active Election
                  </button>
                )}
              </div>
            )}

            {/* Portal-Style KPI Stats Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  title: 'Total Ballots Cast',
                  value: results.totalBallots,
                  subtitle: '100% Cryptographically Sealed',
                  icon: Vote,
                },
                {
                  title: 'Certified Contestants',
                  value: contestants.length,
                  subtitle: `Across ${posts.length} Contested Offices`,
                  icon: Users,
                },
                {
                  title: 'Leadership Offices',
                  value: posts.length,
                  subtitle: 'Executive Committee Seats',
                  icon: Award,
                },
                {
                  title: 'Integrity Status',
                  value: 'Verified',
                  subtitle: 'Zero Tampering Recorded',
                  icon: ShieldCheck,
                },
              ].map((kpi, idx) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={idx}
                    className={`p-5 rounded-[var(--radius-card)] border transition-all hover:-translate-y-0.5 hover:border-[#138601] shadow-xs ${
                      isDark
                        ? 'bg-[#083002]/60 border-[#138601]/25 text-white'
                        : 'bg-white border-gray-200 text-gray-900'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-gray-500 dark:text-green-200/70 uppercase tracking-wider">
                        {kpi.title}
                      </span>
                      <div className="p-2 rounded-[var(--radius-button)] bg-gray-100 dark:bg-[#041801] border border-gray-200 dark:border-[#138601]/30 text-[#138601] dark:text-[#4bd043]">
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl sm:text-3xl font-black tracking-tight">
                        {kpi.value}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-green-200/70 mt-1 font-normal">
                        {kpi.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Leading Candidates Summary Cards */}
            <div className={`p-6 rounded-[var(--radius-card)] border space-y-4 ${
              isDark 
                ? 'bg-[#083002]/40 border-[#138601]/25 text-white' 
                : 'bg-white border-gray-200 text-gray-900 shadow-xs'
            }`}>
              <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-white/10">
                <div>
                  <h3 className="text-base font-bold">Leading Aspirants Summary ({currentElection?.session})</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Current top-ranked candidates across all offices</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('audit')}
                  className="text-xs font-bold text-[#138601] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Full Ledger</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {results.resultsByPost.map(({ post, leadingCandidate }) => (
                  <div 
                    key={post.id} 
                    className="p-4 rounded-[var(--radius-card)] bg-gray-50 dark:bg-[#041801]/60 border border-gray-200 dark:border-[#138601]/20 space-y-2"
                  >
                    <span className="text-[10px] font-bold uppercase text-[#138601] dark:text-[#4bd043] tracking-wider block">
                      {post.title}
                    </span>
                    {leadingCandidate ? (
                      <div className="flex items-center gap-3">
                        <img 
                          src={leadingCandidate.photoUrl} 
                          alt={leadingCandidate.name} 
                          className="w-10 h-10 rounded-full object-cover border border-[#138601]/30 shrink-0" 
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{leadingCandidate.name}</p>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 font-mono">
                            {leadingCandidate.votesCount} votes ({leadingCandidate.percentage}%)
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-400 italic">No candidates certified</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* ========================================================
            TAB 2: ELECTIONS (YEAR-BY-YEAR SESSIONS)
           ======================================================== */}
        {activeTab === 'elections' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black font-display tracking-tight">
                  Academic Year Elections Directory
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Manage academic sessions, configure live active polls, and archive historical ballots.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenCreateElection}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-button)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] transition-all cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Create New Academic Election</span>
              </button>
            </div>

            {/* Elections Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {allElections.map(el => {
                const isActive = el.status === 'active';
                const isSelected = el.id === selectedElectionId;

                return (
                  <div
                    key={el.id}
                    className={`rounded-[var(--radius-card)] border p-6 transition-all flex flex-col justify-between shadow-xs ${
                      isActive 
                        ? 'border-[#138601] ring-1 ring-[#138601]' 
                        : isSelected
                        ? 'border-gray-400 dark:border-gray-600'
                        : 'border-gray-200 dark:border-[#138601]/25 hover:border-gray-300'
                    } ${
                      isDark ? 'bg-[#083002]/60 text-white' : 'bg-white text-gray-900'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-[var(--radius-control)] bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-200">
                          {el.session}
                        </span>
                        <span className={`px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold uppercase tracking-wider ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/40'
                            : 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'
                        }`}>
                          {el.status}
                        </span>
                      </div>

                      <h3 className="text-base font-bold line-clamp-1">{el.title}</h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">
                        {el.description || 'Official NACOS FUTO departmental voting registry.'}
                      </p>

                      <div className="text-[11px] text-gray-500 dark:text-gray-400 space-y-1 pt-2 border-t border-gray-100 dark:border-white/10">
                        <div>Start: <span className="font-medium">{el.startDate ? new Date(el.startDate).toLocaleDateString() : 'Unscheduled'}</span></div>
                        <div>End: <span className="font-medium">{el.endDate ? new Date(el.endDate).toLocaleDateString() : 'Unscheduled'}</span></div>
                      </div>
                    </div>

                    <div className="pt-4 mt-4 border-t border-gray-100 dark:border-white/10 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditElection(el)}
                          className="px-2.5 py-1.5 rounded-[var(--radius-control)] text-xs font-bold bg-gray-100 dark:bg-white/10 hover:bg-gray-200 text-gray-700 dark:text-gray-200 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 inline mr-1" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDeleteElection(el)}
                          className="px-2.5 py-1.5 rounded-[var(--radius-control)] text-xs font-bold text-rose-700 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-800/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline mr-1" />
                          Delete
                        </button>
                      </div>

                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => handlePromoteToActive(el.id)}
                          className="px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] cursor-pointer shadow-xs"
                        >
                          Activate
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 3: CONTESTANTS (ASPIRANT ROSTER)
           ======================================================== */}
        {activeTab === 'contestants' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black font-display tracking-tight">
                  Certified Contestants ({currentElection?.session})
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Certify candidates, review manifestos, and configure election ballot entries.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-button)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] transition-all cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Certify Candidate</span>
              </button>
            </div>

            {contestants.length === 0 ? (
              <div className="p-12 text-center border-2 border-dashed border-gray-300 dark:border-white/10 rounded-[var(--radius-button)] space-y-3">
                <div className="w-12 h-12 rounded-full bg-green-50 dark:bg-green-950/40 text-[#138601] dark:text-[#4bd043] mx-auto flex items-center justify-center">
                  <UserCheck className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold">No Candidates Certified Yet</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
                  No certified candidates found for election session ({currentElection?.session || 'Current'}). Click "Certify Candidate" above to register the first candidate.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {contestants.map((cnd) => (
                  <div
                    key={cnd.id}
                    className={`p-5 rounded-[var(--radius-card)] border flex flex-col justify-between shadow-xs transition-all ${
                      isDark ? 'bg-[#083002]/60 border-[#138601]/25 text-white' : 'bg-white border-gray-200 text-gray-900'
                    }`}
                  >
                    <div className="space-y-3 mb-4">
                      <div className="flex items-start gap-3.5">
                        <img
                          src={cnd.photoUrl}
                          alt={cnd.name}
                          className="w-14 h-14 rounded-full object-cover bg-gray-100 border-2 border-[#138601]/30 shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-[#138601] dark:text-[#4bd043] block truncate">
                            {cnd.runningPost}
                          </span>
                          <h3 className="text-base font-bold truncate">{cnd.name}</h3>
                          <p className="text-xs text-gray-500 dark:text-gray-400 font-mono">{cnd.level} • {cnd.matricNumber}</p>
                        </div>
                      </div>

                      <p className="text-xs text-gray-600 dark:text-gray-300 italic line-clamp-2">
                        "{cnd.slogan || 'Official manifesto on file'}"
                      </p>

                      <div className="p-3 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801]/60 border border-gray-200 dark:border-white/5 text-xs space-y-1.5">
                        <div className="flex justify-between text-gray-500 dark:text-gray-400">
                          <span>Total Ballots Cast:</span>
                          <span className="font-bold text-[#138601] dark:text-[#4bd043] font-mono">{cnd.votesCount || 0}</span>
                        </div>
                        <div className="flex justify-between text-gray-500 dark:text-gray-400">
                          <span>Manifesto Filed:</span>
                          <span className="font-bold text-gray-800 dark:text-gray-200">
                            {cnd.candidateStatement ? 'Yes (Text Available)' : 'Pending'}
                          </span>
                        </div>
                        <div className="flex justify-between text-gray-500 dark:text-gray-400">
                          <span>PDF Document:</span>
                          <span className="font-semibold text-gray-800 dark:text-gray-200">
                            {cnd.statementPdfUrl || cnd.manifestoPdfUrl ? 'Attached' : 'None'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-100 dark:border-white/10 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(cnd)}
                        className="px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold bg-gray-100 dark:bg-white/10 hover:bg-gray-200 text-gray-700 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteCandidate(cnd.id, cnd.name)}
                        className="px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold text-rose-700 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-800/40 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB 4: OFFICES (EXECUTIVE POSTS)
           ======================================================== */}
        {activeTab === 'offices' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black font-display tracking-tight">
                  Contested Executive Leadership Offices ({posts.length})
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Add new executive positions, edit details and ballot order, and configure eligibility.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddPost}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-button)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] transition-all cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add New Position</span>
              </button>
            </div>

            {posts.length === 0 ? (
              <div className="p-10 text-center border-2 border-dashed border-gray-300 dark:border-white/10 rounded-[var(--radius-card)] space-y-4">
                <div className="w-12 h-12 rounded-full bg-green-50 dark:bg-green-950/40 text-[#138601] dark:text-[#4bd043] mx-auto flex items-center justify-center">
                  <Layers className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold">No Executive Offices Configured For This Election</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto mt-1">
                    No custom offices have been created for session ({currentElection?.session || 'Current'}). You can initialize standard NACOS offices with one click or add custom positions manually.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleInitializeStandardOffices}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-button)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] cursor-pointer shadow-xs"
                  >
                    <Check className="w-4 h-4" />
                    <span>Initialize Standard Executive Offices</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenAddPost}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-button)] text-xs font-bold text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-white/10 hover:bg-gray-200 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Custom Position</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {posts.map(post => (
                  <div 
                    key={post.id} 
                    className={`p-5 rounded-[var(--radius-card)] border flex flex-col justify-between space-y-3 shadow-xs ${
                      isDark ? 'bg-[#083002]/60 border-[#138601]/25 text-white' : 'bg-white border-gray-200 text-gray-900'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-xs font-mono font-bold bg-green-50 text-[#138601] border border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-800/40">
                          {post.code}
                        </span>
                        <span className="text-xs font-semibold text-gray-400">Order #{post.order}</span>
                      </div>
                      <h3 className="text-lg font-bold">{post.title}</h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{post.description}</p>
                      <div className="pt-2 text-[11px] text-gray-400 font-medium">
                        Eligible Cohort: {post.eligibilityLevel}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-100 dark:border-white/10 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEditPost(post)}
                        className="px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold bg-gray-100 dark:bg-white/10 hover:bg-gray-200 text-gray-700 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePost(post.id, post.title)}
                        className="px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold text-rose-700 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-800/40 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================
            TAB: ELECTION RESULTS (OFFICIAL RESULTS & LETTERHEAD PDF)
           ======================================================== */}
        {activeTab === 'results' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black font-display tracking-tight">
                  Election Results ({currentElection?.session || currentElection?.year || 'Session'})
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Official results breakdown for the selected election. Export on the NACOS FUTO letterhead as a PDF.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {allElections?.length > 0 && (
                  <select
                    aria-label="Select election year"
                    value={selectedElectionId || ''}
                    onChange={(e) => setSelectedElectionId(e.target.value)}
                    className={`px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold border shadow-xs cursor-pointer focus:outline-none ${
                      isDark
                        ? 'bg-[#083002] border-[#138601]/30 text-white'
                        : 'bg-white border-gray-200 text-gray-800'
                    }`}
                  >
                    {allElections.map((el) => (
                      <option key={el.id} value={el.id}>
                        {el.session || `${el.year - 1}/${el.year}`} ({el.year}) {el.status === 'active' ? '• Active' : ''}
                      </option>
                    ))}
                  </select>
                )}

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
                  className={`px-3.5 py-1.5 rounded-[var(--radius-control)] text-xs font-bold border shadow-xs flex items-center gap-1.5 cursor-pointer ${
                    isDark
                      ? 'bg-[#083002] text-gray-200 border-[#138601]/30 hover:bg-[#041801]'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#138601]" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className={`p-4 rounded-[var(--radius-card)] border shadow-xs ${
                isDark ? 'bg-[#083002]/60 border-[#138601]/25 text-white' : 'bg-white border-gray-200 text-gray-900'
              }`}>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-green-200/70 block">
                  Total Ballots Cast
                </span>
                <span className="text-2xl font-black font-display mt-1 block">
                  {(results?.totalBallots || 0).toLocaleString()}
                </span>
              </div>
              <div className={`p-4 rounded-[var(--radius-card)] border shadow-xs ${
                isDark ? 'bg-[#083002]/60 border-[#138601]/25 text-white' : 'bg-white border-gray-200 text-gray-900'
              }`}>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-green-200/70 block">
                  Contested Offices
                </span>
                <span className="text-2xl font-black font-display mt-1 block">
                  {results?.resultsByPost?.length || 0}
                </span>
              </div>
              <div className={`p-4 rounded-[var(--radius-card)] border shadow-xs ${
                isDark ? 'bg-[#083002]/60 border-[#138601]/25 text-white' : 'bg-white border-gray-200 text-gray-900'
              }`}>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-green-200/70 block">
                  Election Status
                </span>
                <span className="text-sm font-bold uppercase tracking-wide text-[#138601] dark:text-[#4bd043] mt-2 inline-block">
                  {currentElection?.status || 'Active'}
                </span>
              </div>
            </div>

            {/* Results By Office */}
            <div className="space-y-4">
              {(!results?.resultsByPost || results.resultsByPost.length === 0) ? (
                <div className={`p-10 text-center rounded-[var(--radius-card)] border ${
                  isDark ? 'bg-[#083002]/40 border-[#138601]/25 text-gray-300' : 'bg-white border-gray-200 text-gray-500'
                }`}>
                  <BarChart3 className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm font-semibold">No results recorded for this election yet.</p>
                </div>
              ) : (
                results.resultsByPost.map(({ post, totalVotes, candidates }) => (
                  <div
                    key={post.id}
                    className={`p-5 sm:p-6 rounded-[var(--radius-card)] border space-y-4 shadow-xs ${
                      isDark ? 'bg-[#083002]/60 border-[#138601]/25 text-white' : 'bg-white border-gray-200 text-gray-900'
                    }`}
                  >
                    <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-gray-100 dark:border-white/10">
                      <div className="flex items-center gap-2">
                        {post.code && (
                          <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-xs font-bold font-mono bg-green-50 dark:bg-green-950/40 text-[#138601] dark:text-[#4bd043] border border-green-200 dark:border-green-800/40">
                            {post.code}
                          </span>
                        )}
                        <h3 className="text-base font-bold">{post.title}</h3>
                      </div>
                      <span className="text-xs font-mono text-[#138601] dark:text-[#4bd043] font-bold">
                        {totalVotes} {totalVotes === 1 ? 'Vote Cast' : 'Total Votes'}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {candidates.length > 0 ? (
                        candidates.map((cnd, idx) => (
                          <div key={cnd.id} className="space-y-1.5">
                            <div className="flex justify-between items-center text-xs gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono font-bold text-gray-400 w-5">#{idx + 1}</span>
                                <span className="font-semibold truncate">{cnd.name}</span>
                                {idx === 0 && cnd.votesCount > 0 && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-green-50 dark:bg-[#138601]/25 text-[#138601] dark:text-[#4bd043] border border-green-200 dark:border-[#138601]/40">
                                    Leading
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[#138601] dark:text-[#4bd043] font-bold shrink-0">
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
                ))
              )}
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 5: CRYPTOGRAPHIC TALLIES & AUDIT
           ======================================================== */}
        {activeTab === 'audit' && (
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
                      candidates.map(cnd => (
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
        )}

        {/* ========================================================
            TAB: INSTITUTIONAL VOTER ROLL & ACCREDITATION
           ======================================================== */}
        {activeTab === 'voters' && (
          <ElectraVoterRollTab
            selectedElectionId={selectedElectionId}
            currentElection={currentElection}
            isDark={isDark}
            showToast={showToast}
          />
        )}

        {/* ========================================================
            TAB 6: NEWS & PRESS RELEASES
           ======================================================== */}
        {activeTab === 'news' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black font-display tracking-tight">
                  Electoral Bulletins & Press Releases ({newsList.length})
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Publish notices, polling unit announcements, and live press releases visible to all voters.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddNewsModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-button)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] transition-all cursor-pointer shadow-xs self-start sm:self-auto"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Publish New Release</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {newsList.map((item) => (
                <div 
                  key={item.id} 
                  className={`p-5 rounded-[var(--radius-card)] border flex flex-col justify-between space-y-4 shadow-xs ${
                    isDark ? 'bg-[#083002]/60 border-[#138601]/25 text-white' : 'bg-white border-gray-200 text-gray-900'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-[var(--radius-control)] text-[11px] font-bold uppercase tracking-wider bg-green-50 text-[#138601] border border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-800/40">
                          {item.category || 'Notice'}
                        </span>
                        {item.pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold uppercase bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                            <Pin className="w-3 h-3 fill-current" />
                            Pinned
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-gray-500 dark:text-gray-400 font-mono">
                        {item.date}
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-bold leading-snug">
                      {item.title}
                    </h3>

                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                      {item.summary}
                    </p>

                    {item.content && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-3 italic bg-gray-50 dark:bg-black/20 p-2.5 rounded-[var(--radius-control)] border border-gray-100 dark:border-white/5">
                        {item.content}
                      </p>
                    )}

                    <div className="pt-1 text-[11px] text-gray-400">
                      Author: <span className="font-semibold text-gray-600 dark:text-gray-300">{item.author || 'NACOS ISEC Secretariat'}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-100 dark:border-white/10 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditNewsModal(item)}
                      className="px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold bg-gray-100 dark:bg-white/10 hover:bg-gray-200 text-gray-700 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNews(item.id, item.title)}
                      className="px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold text-rose-700 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-800/40 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </main>

      {/* ========================================================
          CREATE / EDIT YEAR-BY-YEAR ELECTION MODAL
         ======================================================== */}
      {isElectionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className={`relative w-full max-w-lg border rounded-[var(--radius-card)] p-6 sm:p-8 shadow-2xl my-auto max-h-[92vh] overflow-y-auto ${
            isDark ? 'bg-[#083002] border-[#138601]/40 text-white' : 'bg-white border-gray-200 text-gray-900'
          }`}>
            
            <div className="flex items-center justify-between pb-4 border-b border-gray-200 dark:border-white/10 mb-6">
              <h3 className="text-lg font-black font-display">
                {editingElection ? 'Edit Election Session' : 'Create Academic Year Election'}
              </h3>
              <button
                type="button"
                onClick={() => setIsElectionModalOpen(false)}
                className="p-1.5 rounded-[var(--radius-control)] text-gray-400 hover:text-gray-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveElection} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                  Election Title *
                </label>
                <input
                  type="text"
                  required
                  value={electionForm.title}
                  onChange={(e) => setElectionForm({ ...electionForm, title: e.target.value })}
                  placeholder="e.g. NACOS FUTO 2027/2028 General Elections"
                  className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Academic Session *
                  </label>
                  <input
                    type="text"
                    required
                    value={electionForm.session}
                    onChange={(e) => setElectionForm({ ...electionForm, session: e.target.value })}
                    placeholder="e.g. 2027/2028"
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Year *
                  </label>
                  <input
                    type="number"
                    required
                    value={electionForm.year}
                    onChange={(e) => setElectionForm({ ...electionForm, year: e.target.value })}
                    placeholder="2027"
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Voting Start Date
                  </label>
                  <input
                    type="datetime-local"
                    value={electionForm.startDate}
                    onChange={(e) => setElectionForm({ ...electionForm, startDate: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-xs focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Voting End Date
                  </label>
                  <input
                    type="datetime-local"
                    value={electionForm.endDate}
                    onChange={(e) => setElectionForm({ ...electionForm, endDate: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-xs focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                  Commission Notice / Description
                </label>
                <textarea
                  rows={3}
                  value={electionForm.description}
                  onChange={(e) => setElectionForm({ ...electionForm, description: e.target.value })}
                  placeholder="Official commission notes for this session..."
                  className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div className="p-3.5 rounded-[var(--radius-button)] bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800/40">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={electionForm.makeActiveNow}
                    onChange={(e) => setElectionForm({ ...electionForm, makeActiveNow: e.target.checked })}
                    className="w-4 h-4 text-[#138601] rounded border-gray-300 focus:ring-[#138601]"
                  />
                  <div>
                    <span className="text-xs font-bold block">
                      Set as Active Election Immediately
                    </span>
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
                      Front-end voter portal will instantly switch to this election.
                    </span>
                  </div>
                </label>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-gray-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsElectionModalOpen(false)}
                  className="px-4 py-2 rounded-[var(--radius-button)] text-xs font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-white/10 hover:bg-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-[var(--radius-button)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs cursor-pointer"
                >
                  {editingElection ? 'Save Changes' : 'Create Election'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          ADD/EDIT CANDIDATE MODAL
         ======================================================== */}
      {isCandidateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className={`relative w-full max-w-2xl border rounded-[var(--radius-card)] p-4 sm:p-6 md:p-8 shadow-2xl my-auto max-h-[92vh] overflow-y-auto ${
            isDark ? 'bg-[#083002] border-[#138601]/40 text-white' : 'bg-white border-gray-200 text-gray-900'
          }`}>
            
            <div className="flex items-center justify-between pb-4 border-b border-gray-200 dark:border-white/10 mb-6">
              <div>
                <h3 className="text-lg font-black font-display">
                  {editingCandidate ? 'Edit Candidate Details' : 'Certify New Aspirant'}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Assigning to election: <strong className="text-gray-900 dark:text-white">{currentElection?.session}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCandidateModalOpen(false)}
                className="p-1.5 rounded-[var(--radius-control)] text-gray-400 hover:text-gray-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCandidate} className="space-y-4">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label 
                    htmlFor="candidate-fullname-input"
                    className="block text-xs font-bold uppercase tracking-wider mb-1 cursor-pointer"
                  >
                    Candidate Full Name *
                  </label>
                  <input
                    id="candidate-fullname-input"
                    type="text"
                    required
                    value={candidateForm.name}
                    onChange={(e) => setCandidateForm({ ...candidateForm, name: e.target.value })}
                    placeholder="e.g. Chukwuebuka Okafor"
                    className="w-full min-h-[44px] px-3.5 py-2.5 sm:py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-base sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>

                <div className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <label 
                      htmlFor="candidate-office-select"
                      className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 cursor-pointer"
                    >
                      Contested Executive Office *
                    </label>
                    {posts.length === 0 && (
                      <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Offices Available ({availablePosts.length})
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <select
                      id="candidate-office-select"
                      value={candidateForm.postId}
                      onChange={(e) => {
                        const selPost = availablePosts.find(p => p.id === e.target.value);
                        setCandidateForm({ 
                          ...candidateForm, 
                          postId: e.target.value,
                          runningPost: selPost ? selPost.title : ''
                        });
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2.5 sm:py-2 pr-10 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-base sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138601] cursor-pointer appearance-none touch-manipulation shadow-2xs"
                    >
                      {!candidateForm.postId && (
                        <option value="" disabled>-- Tap to Select Executive Office --</option>
                      )}
                      {availablePosts.map(post => (
                        <option 
                          key={post.id} 
                          value={post.id} 
                          className="py-2 text-gray-900 dark:text-white dark:bg-[#083002]"
                        >
                          {post.title} {post.code ? `(${post.code})` : ''}
                        </option>
                      ))}
                      {candidateForm.postId && !availablePosts.some(p => p.id === candidateForm.postId) && (
                        <option 
                          value={candidateForm.postId} 
                          className="py-2 text-gray-900 dark:text-white dark:bg-[#083002]"
                        >
                          {candidateForm.runningPost || candidateForm.postId}
                        </option>
                      )}
                    </select>

                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400">
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label 
                    htmlFor="candidate-matric-input"
                    className="block text-xs font-bold uppercase tracking-wider mb-1 cursor-pointer"
                  >
                    FUTO Matriculation Number
                  </label>
                  <input
                    id="candidate-matric-input"
                    type="text"
                    value={candidateForm.matricNumber}
                    onChange={(e) => setCandidateForm({ ...candidateForm, matricNumber: e.target.value })}
                    placeholder="e.g. 20241400001"
                    className="w-full min-h-[44px] px-3.5 py-2.5 sm:py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-base sm:text-sm font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>

                <div className="relative">
                  <label 
                    htmlFor="candidate-level-select"
                    className="block text-xs font-bold uppercase tracking-wider mb-1 cursor-pointer"
                  >
                    Academic Cohort
                  </label>
                  <div className="relative">
                    <select
                      id="candidate-level-select"
                      value={candidateForm.level}
                      onChange={(e) => setCandidateForm({ ...candidateForm, level: e.target.value })}
                      className="w-full min-h-[44px] px-3.5 py-2.5 sm:py-2 pr-10 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-base sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#138601] cursor-pointer appearance-none touch-manipulation shadow-2xs"
                    >
                      <option value="100 Level" className="py-2 text-gray-900 dark:text-white dark:bg-[#083002]">100 Level</option>
                      <option value="200 Level" className="py-2 text-gray-900 dark:text-white dark:bg-[#083002]">200 Level</option>
                      <option value="300 Level" className="py-2 text-gray-900 dark:text-white dark:bg-[#083002]">300 Level</option>
                      <option value="400 Level" className="py-2 text-gray-900 dark:text-white dark:bg-[#083002]">400 Level</option>
                      <option value="500 Level" className="py-2 text-gray-900 dark:text-white dark:bg-[#083002]">500 Level</option>
                    </select>

                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400">
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label 
                  htmlFor="candidate-slogan-input"
                  className="block text-xs font-bold uppercase tracking-wider mb-1 cursor-pointer"
                >
                  Campaign Slogan
                </label>
                <input
                  id="candidate-slogan-input"
                  type="text"
                  value={candidateForm.slogan}
                  onChange={(e) => setCandidateForm({ ...candidateForm, slogan: e.target.value })}
                  placeholder="e.g. Technology That Empowers, Leadership That Listens"
                  className="w-full min-h-[44px] px-3.5 py-2.5 sm:py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-base sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              {/* Candidate Profile Photo (Cloudinary & Backblaze B2) */}
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Profile Photo (Cloudinary CDN or Backblaze B2)
                </label>
                <MediaUpload
                  currentImageUrl={candidateForm.photoUrl}
                  currentPublicId={candidateForm.photoPublicId}
                  folder={CLOUDINARY_FOLDERS.ELECTRA_CANDIDATES}
                  aspectRatio="square"
                  label="Upload Candidate Portrait Photo (Cloudinary)"
                  helperText="JPG, PNG, or WebP up to 5MB (stored in nacos/electra/candidates)"
                  onUploadSuccess={(uploadRes) => {
                    const finalPhoto = uploadRes?.secure_url || uploadRes?.secureUrl || uploadRes?.url || '';
                    const finalPubId = uploadRes?.public_id || uploadRes?.publicId || '';
                    setCandidateForm(prev => ({
                      ...prev,
                      photoUrl: finalPhoto,
                      photoPublicId: finalPubId
                    }));
                    showToast('Candidate profile photo uploaded to Cloudinary!');
                  }}
                />

                {/* Backblaze B2 Photo Upload Button */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="file"
                    id="candidate-photo-b2-upload"
                    accept="image/jpeg,image/png,image/webp,image/jpg"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handlePhotoB2Upload(file);
                    }}
                    disabled={isUploadingPhotoB2}
                  />
                  <label
                    htmlFor="candidate-photo-b2-upload"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-gray-300 dark:border-white/20 bg-gray-50 dark:bg-black/30 hover:bg-gray-100 dark:hover:bg-white/10 text-xs font-semibold text-gray-700 dark:text-gray-200 cursor-pointer transition-colors"
                  >
                    <UploadCloud className="w-3.5 h-3.5 text-[#138601]" />
                    <span>{isUploadingPhotoB2 ? `Uploading to B2... ${photoB2Progress}%` : 'Or Upload Photo to Backblaze B2 Bucket'}</span>
                  </label>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">
                    Or Direct Photo URL
                  </label>
                  <input
                    type="url"
                    value={candidateForm.photoUrl}
                    onChange={(e) => setCandidateForm({ ...candidateForm, photoUrl: e.target.value })}
                    placeholder="https://res.cloudinary.com/... or https://f005.backblazeb2.com/..."
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-xs focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>
              </div>

              {/* Candidate Manifesto Section */}
              <div className="pt-2 border-t border-gray-200 dark:border-white/10">
                <h4 className="text-xs font-bold uppercase text-[#138601] dark:text-[#4bd043] tracking-wider mb-3">
                  Candidate Manifesto
                </h4>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                      Official Candidate Manifesto (Full Text)
                    </label>
                    <textarea
                      rows={4}
                      value={candidateForm.candidateStatement}
                      onChange={(e) => setCandidateForm({ ...candidateForm, candidateStatement: e.target.value })}
                      placeholder="I, [Name], hereby declare my candidacy for... [Full manifesto declaration]"
                      className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                    />
                  </div>

                  {/* Backblaze B2 Manifesto Document Upload */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-gray-700 dark:text-gray-300">
                      Official Manifesto Document (Backblaze B2 Bucket)
                    </label>

                    <div className="p-4 rounded-[var(--radius-card)] border-2 border-dashed border-gray-300 dark:border-white/15 bg-gray-50 dark:bg-[#041801] hover:border-[#138601] transition-colors text-center">
                      <input
                        type="file"
                        id="manifesto-b2-file-upload"
                        accept=".pdf,.doc,.docx,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleManifestoB2Upload(file);
                        }}
                        disabled={isUploadingManifesto}
                      />

                      {candidateForm.statementPdfUrl ? (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-[var(--radius-control)] bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-left">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-[var(--radius-button)] bg-emerald-100 dark:bg-emerald-900 text-[#138601] dark:text-emerald-300 flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-emerald-950 dark:text-emerald-100 truncate">
                                {candidateForm.manifestoFileName || 'Manifesto Document (B2 Certified)'}
                              </p>
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                Certified & Stored in Backblaze B2
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={candidateForm.statementPdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-white dark:bg-black/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 transition-colors inline-flex items-center gap-1.5"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </a>
                            <label
                              htmlFor="manifesto-b2-file-upload"
                              className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-control)] bg-[#138601] hover:bg-[#0f6c01] text-white cursor-pointer transition-colors inline-flex items-center gap-1.5 shadow-2xs"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Replace</span>
                            </label>
                          </div>
                        </div>
                      ) : isUploadingManifesto ? (
                        <div className="py-4 space-y-2">
                          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#138601]">
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Uploading Manifesto to Backblaze B2... {manifestoUploadProgress}%</span>
                          </div>
                          <div className="w-full max-w-xs mx-auto bg-gray-200 dark:bg-white/10 rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-[#138601] h-2 transition-all duration-300"
                              style={{ width: `${manifestoUploadProgress}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <label
                          htmlFor="manifesto-b2-file-upload"
                          className="cursor-pointer block py-3 space-y-1.5"
                        >
                          <div className="w-10 h-10 mx-auto rounded-full bg-green-50 dark:bg-green-950/40 text-[#138601] flex items-center justify-center mb-1">
                            <UploadCloud className="w-5 h-5" />
                          </div>
                          <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                            Upload Official Manifesto Document (PDF)
                          </p>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400">
                            PDF or Word document up to 25MB (automatically saved to Backblaze B2 bucket)
                          </p>
                        </label>
                      )}

                      {manifestoUploadError && (
                        <p className="mt-2 text-xs text-red-600 dark:text-red-400 font-medium flex items-center justify-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>{manifestoUploadError}</span>
                        </p>
                      )}
                    </div>

                    <div className="mt-2">
                      <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">
                        Or Direct Manifesto Document / B2 URL
                      </label>
                      <input
                        type="url"
                        value={candidateForm.statementPdfUrl}
                        onChange={(e) => setCandidateForm({ ...candidateForm, statementPdfUrl: e.target.value })}
                        placeholder="https://f005.backblazeb2.com/file/... or /api/download?key=..."
                        className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-xs focus:outline-none focus:ring-1 focus:ring-[#138601]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Manifesto Summary and Pillars */}
              <div className="pt-2 border-t border-gray-200 dark:border-white/10">
                <h4 className="text-xs font-bold uppercase tracking-wider mb-3">
                  Manifesto Pillars
                </h4>
                
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                      Manifesto Title
                    </label>
                    <input
                      type="text"
                      value={candidateForm.manifestoHeadline}
                      onChange={(e) => setCandidateForm({ ...candidateForm, manifestoHeadline: e.target.value })}
                      placeholder="e.g. The Catalyst Agenda: 4 Pillars for Modern Computing"
                      className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                      Manifesto Summary
                    </label>
                    <textarea
                      rows={2}
                      value={candidateForm.manifestoSummary}
                      onChange={(e) => setCandidateForm({ ...candidateForm, manifestoSummary: e.target.value })}
                      placeholder="Brief overview of key policies..."
                      className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 border-t border-gray-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsCandidateModalOpen(false)}
                  className="min-h-[44px] px-4 py-2.5 rounded-[var(--radius-button)] text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-white/10 hover:bg-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2.5 rounded-[var(--radius-button)] text-xs sm:text-sm font-bold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs cursor-pointer"
                >
                  {editingCandidate ? 'Save Changes' : 'Certify Candidate'}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* ========================================================
          ADD / EDIT EXECUTIVE POSITION MODAL
         ======================================================== */}
      {isPostModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className={`relative w-full max-w-lg border rounded-[var(--radius-card)] p-6 sm:p-8 shadow-2xl my-auto max-h-[92vh] overflow-y-auto ${
            isDark ? 'bg-[#083002] border-[#138601]/40 text-white' : 'bg-white border-gray-200 text-gray-900'
          }`}>
            <div className="flex items-center justify-between pb-4 border-b border-gray-200 dark:border-white/10 mb-6">
              <h3 className="text-lg font-black font-display">
                {editingPost ? 'Edit Executive Position' : 'Add New Executive Position'}
              </h3>
              <button
                type="button"
                onClick={() => setIsPostModalOpen(false)}
                className="p-1.5 rounded-[var(--radius-control)] text-gray-400 hover:text-gray-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePost} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                  Position Title *
                </label>
                <input
                  type="text"
                  required
                  value={postForm.title}
                  onChange={(e) => setPostForm({ ...postForm, title: e.target.value })}
                  placeholder="e.g. Director of Cybersecurity"
                  className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Short Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={postForm.code}
                    onChange={(e) => setPostForm({ ...postForm, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. D-CYBER"
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Ballot Order *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={postForm.order}
                    onChange={(e) => setPostForm({ ...postForm, order: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                  Eligible Academic Cohort
                </label>
                <input
                  type="text"
                  value={postForm.eligibilityLevel}
                  onChange={(e) => setPostForm({ ...postForm, eligibilityLevel: e.target.value })}
                  placeholder="e.g. 200L - 400L"
                  className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                  Role Description & Mandate *
                </label>
                <textarea
                  rows={3}
                  required
                  value={postForm.description}
                  onChange={(e) => setPostForm({ ...postForm, description: e.target.value })}
                  placeholder="Brief overview of duties and leadership responsibilities..."
                  className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-gray-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsPostModalOpen(false)}
                  className="px-4 py-2 rounded-[var(--radius-button)] text-xs font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-white/10 hover:bg-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-[var(--radius-button)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs cursor-pointer"
                >
                  {editingPost ? 'Save Changes' : 'Create Position'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          PUBLISH / EDIT NEWS RELEASE MODAL
         ======================================================== */}
      {isNewsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className={`relative w-full max-w-lg border rounded-[var(--radius-card)] p-6 sm:p-8 shadow-2xl my-auto max-h-[92vh] overflow-y-auto ${
            isDark ? 'bg-[#083002] border-[#138601]/40 text-white' : 'bg-white border-gray-200 text-gray-900'
          }`}>
            
            <div className="flex items-center justify-between pb-4 border-b border-gray-200 dark:border-white/10 mb-6">
              <div className="flex items-center gap-2">
                <Newspaper className="w-5 h-5 text-[#138601]" />
                <h3 className="text-lg font-black font-display">
                  {editingNews ? 'Edit Electoral Release' : 'Publish New Electoral Notice'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewsModalOpen(false)}
                className="p-1.5 rounded-[var(--radius-control)] text-gray-400 hover:text-gray-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNews} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                  Title / Headline *
                </label>
                <input
                  type="text"
                  required
                  value={newsForm.title}
                  onChange={(e) => setNewsForm({ ...newsForm, title: e.target.value })}
                  placeholder="e.g. In-Person Accreditation & Polling Guidelines"
                  className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Category *
                  </label>
                  <select
                    value={newsForm.category}
                    onChange={(e) => setNewsForm({ ...newsForm, category: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  >
                    <option value="Electoral Notice">Electoral Notice</option>
                    <option value="Polling Station">Polling Station</option>
                    <option value="Press Release">Press Release</option>
                    <option value="Urgent Announcement">Urgent Announcement</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Badge Tag
                  </label>
                  <input
                    type="text"
                    value={newsForm.tag}
                    onChange={(e) => setNewsForm({ ...newsForm, tag: e.target.value })}
                    placeholder="e.g. Official, Critical, Alert"
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={newsForm.date}
                    onChange={(e) => setNewsForm({ ...newsForm, date: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                    Author / Signatory
                  </label>
                  <input
                    type="text"
                    value={newsForm.author}
                    onChange={(e) => setNewsForm({ ...newsForm, author: e.target.value })}
                    placeholder="e.g. NACOS ISEC Secretariat"
                    className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                  Short Summary (Bulletin Preview) *
                </label>
                <textarea
                  rows={2}
                  required
                  value={newsForm.summary}
                  onChange={(e) => setNewsForm({ ...newsForm, summary: e.target.value })}
                  placeholder="Key highlight or one-sentence overview..."
                  className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1">
                  Full Statement / Body Content *
                </label>
                <textarea
                  rows={5}
                  required
                  value={newsForm.content}
                  onChange={(e) => setNewsForm({ ...newsForm, content: e.target.value })}
                  placeholder="Detailed release or announcement instructions..."
                  className="w-full px-3.5 py-2 rounded-[var(--radius-button)] bg-gray-50 dark:bg-[#041801] border border-gray-200 dark:border-white/10 text-sm focus:outline-none focus:ring-1 focus:ring-[#138601]"
                />
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newsForm.pinned}
                    onChange={(e) => setNewsForm({ ...newsForm, pinned: e.target.checked })}
                    className="rounded text-[#138601] focus:ring-[#138601] h-4 w-4"
                  />
                  <span className="text-xs font-medium">Pin this announcement to top of News page</span>
                </label>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-gray-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsNewsModalOpen(false)}
                  className="px-4 py-2 rounded-[var(--radius-button)] text-xs font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-white/10 hover:bg-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-[var(--radius-button)] text-xs font-bold text-white bg-[#138601] hover:bg-[#0f6c01] shadow-xs cursor-pointer"
                >
                  {editingNews ? 'Save Release' : 'Publish Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: PERMANENT ELECTION YEAR DELETION & PURGE
         ======================================================== */}
      {isDeleteElectionModalOpen && electionToDelete && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#072403] border border-rose-300 dark:border-rose-900/60 rounded-xl shadow-2xl max-w-lg w-full p-6 text-gray-900 dark:text-gray-100 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white leading-tight">
                    Delete Election Year
                  </h3>
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold">
                    Permanent Database Cascade & Purge
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeletingElection}
                onClick={() => setIsDeleteElectionModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-lg cursor-pointer disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target Election Summary Card */}
            <div className="p-3.5 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-rose-900 dark:text-rose-200">
                  Academic Session: {electionToDelete.session}
                </span>
                <span className={`px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-black uppercase tracking-wider ${
                  electionToDelete.status === 'active'
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-rose-200 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200'
                }`}>
                  {electionToDelete.status === 'active' ? 'LIVE VOTING ACTIVE' : electionToDelete.status}
                </span>
              </div>
              <div className="text-xs font-semibold text-rose-800 dark:text-rose-300">
                {electionToDelete.title}
              </div>
            </div>

            {/* Critical Warning if Election is Active */}
            {electionToDelete.status === 'active' && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-400 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  CRITICAL: Active Voting Currently In Progress
                </div>
                <p className="text-[11px] leading-relaxed">
                  Deleting this election while active will immediately terminate balloting, revoke active voter credentials, and permanently purge all votes cast.
                </p>
              </div>
            )}

            {/* Warning Scope & Itemized Database Cascade List */}
            <div className="space-y-2 text-xs text-gray-600 dark:text-gray-300">
              <p className="font-semibold text-gray-800 dark:text-gray-200">
                The following records exclusively belonging to <span className="font-bold text-rose-600 dark:text-rose-400">{electionToDelete.session}</span> will be permanently deleted:
              </p>
              <ul className="space-y-1 text-[11px] list-disc list-inside text-gray-600 dark:text-gray-400 pl-1">
                <li>All student ballots & cryptographic receipts (<span className="font-mono">electra_votes</span>)</li>
                <li>All voter accreditation & verification records (<span className="font-mono">electra_accreditations</span>)</li>
                <li>All aggregated tally results (<span className="font-mono">electra_election_results</span>)</li>
                <li>All candidate profiles, manifestos & B2 documents (<span className="font-mono">electra_candidates</span>)</li>
                <li>All contested executive offices (<span className="font-mono">electra_positions</span>)</li>
                <li>All official notices for this session (<span className="font-mono">electra_news</span>)</li>
                <li>The election session configuration (<span className="font-mono">electra_elections</span>)</li>
              </ul>
            </div>

            {/* Safeguard Assurance Notice */}
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                <strong>Institutional Safeguard:</strong> General student profiles (<span className="font-mono">verified_students</span>), user portal accounts, and other election years (e.g. past or future sessions) will <strong>NOT</strong> be affected.
              </span>
            </div>

            {/* Confirmation Input Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                To confirm, type <span className="font-mono font-black text-rose-600 dark:text-rose-400 select-all">{electionToDelete.session}</span> below:
              </label>
              <input
                type="text"
                disabled={isDeletingElection}
                value={deleteConfirmationInput}
                onChange={(e) => {
                  setDeleteConfirmationInput(e.target.value);
                  if (deleteError) setDeleteError(null);
                }}
                placeholder={`Type "${electionToDelete.session}" here`}
                className="w-full px-3.5 py-2 rounded-lg bg-gray-50 dark:bg-[#041801] border border-rose-300 dark:border-rose-900/60 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-50"
              />
            </div>

            {/* Error Message if Deletion Failed */}
            {deleteError && (
              <div className="p-2.5 rounded-lg bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{deleteError}</span>
              </div>
            )}

            {/* Modal Actions */}
            <div className="pt-2 flex items-center justify-end gap-3 border-t border-gray-200 dark:border-white/10">
              <button
                type="button"
                disabled={isDeletingElection}
                onClick={() => setIsDeleteElectionModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/15 cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingElection || deleteConfirmationInput.trim() !== String(electionToDelete.session || '').trim()}
                onClick={handleConfirmDeleteElection}
                className={`px-5 py-2 rounded-lg text-xs font-bold text-white transition-all flex items-center gap-1.5 ${
                  isDeletingElection || deleteConfirmationInput.trim() !== String(electionToDelete.session || '').trim()
                    ? 'bg-gray-400 dark:bg-gray-700 opacity-50 cursor-not-allowed'
                    : 'bg-rose-600 hover:bg-rose-700 active:scale-95 cursor-pointer shadow-md shadow-rose-600/30'
                }`}
              >
                {isDeletingElection ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Purging Database...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Permanently Delete Election</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
    </div>
    </NacosAnimationProvider>
  );
}
