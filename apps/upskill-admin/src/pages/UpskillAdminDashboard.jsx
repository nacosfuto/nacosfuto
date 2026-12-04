import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  Layers,
  Video,
  Users,
  GraduationCap,
  CheckCircle2,
  X,
  Search,
  Plus,
  Trash2,
  Edit3,
  Play,
  Calendar,
  Clock,
  MapPin,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  Sun,
  Moon,
  AlertCircle,
  Copy,
  Sliders,
  Filter,
  Check,
  ArrowRight,
  Database,
  ChevronRight,
  TrendingUp,
  FileSpreadsheet,
  Award
} from 'lucide-react';
import UpskillAdminLayout from '../components/UpskillAdminLayout';
import * as upskillService from '@nacos/supabase/upskillService';
import { getAppUrls } from '@nacos/config/urls';
import { useTheme } from '../context/ThemeContext';

// Helper to extract YouTube video ID
function getYouTubeVideoId(urlOrId) {
  if (!urlOrId) return '';
  let clean = String(urlOrId).trim();
  if (clean.includes('v=')) {
    clean = clean.split('v=')[1].split('&')[0];
  } else if (clean.includes('youtu.be/')) {
    clean = clean.split('youtu.be/')[1].split('?')[0];
  } else if (clean.includes('embed/')) {
    clean = clean.split('embed/')[1].split('?')[0];
  }
  return clean.substring(0, 11);
}

function getStoredAdminSession() {
  if (typeof window === 'undefined') return null;
  try {
    const portal = localStorage.getItem('nacos_portal_admin_session');
    if (portal) {
      const parsed = JSON.parse(portal);
      return {
        name: parsed.name || parsed.full_name || 'Portal Administrator',
        email: parsed.email || 'portal-admin@nacos.org.ng',
        role: 'Portal Administrator',
        badge: 'Super Admin'
      };
    }
    const web = localStorage.getItem('nacos_website_admin_session');
    if (web) {
      const parsed = JSON.parse(web);
      return {
        name: parsed.name || parsed.full_name || 'Website Administrator',
        email: parsed.email || 'web-admin@nacos.org.ng',
        role: 'Website CMS Admin',
        badge: 'CMS Admin'
      };
    }
    const upskill = localStorage.getItem('nacos_upskill_user');
    if (upskill) {
      const parsed = JSON.parse(upskill);
      return {
        name: parsed.name || parsed.user_metadata?.full_name || 'Upskill Instructor',
        email: parsed.email || 'instructor@nacos.org.ng',
        role: parsed.role === 'admin' ? 'System Administrator' : 'Technical Instructor',
        badge: parsed.isCreator ? 'Approved Creator' : 'Lead Fellow'
      };
    }
  } catch (_) {}
  return {
    name: 'Upskill Administrator',
    email: 'admin@nacos.org.ng',
    role: 'System Administrator',
    badge: 'Super Admin'
  };
}

export default function UpskillAdminDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const urls = getAppUrls();
  const isDark = theme === 'dark';

  const tabParam = searchParams.get('tab') || 'overview';
  const [activeTab, setActiveTab] = useState(tabParam);

  useEffect(() => {
    if (tabParam && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    setSearchParams({ tab: newTab });
  };

  const [adminSession] = useState(getStoredAdminSession);

  // Global Toast State
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // ─── Live Data Collections ───
  const [courses, setCourses] = useState([]);
  const [topics, setTopics] = useState([]);
  const [selectedCourseForTopics, setSelectedCourseForTopics] = useState(null);
  const [creatorApps, setCreatorApps] = useState([]);
  const [approvedCreators, setApprovedCreators] = useState([]);
  const [verifiedCreatorsList, setVerifiedCreatorsList] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  // Load all live data from Supabase
  const loadAllData = async (isBackground = false) => {
    if (!isBackground) setIsRefreshing(true);
    try {
      const [allCourses, apps, creators, verified, enrolls] = await Promise.all([
        upskillService.getCourses(),
        upskillService.getCreatorApplications(),
        upskillService.getApprovedCreators(),
        upskillService.getVerifiedCreators(),
        upskillService.fetchEnrollmentsFromSupabase().catch(() => [])
      ]);

      const loadedCourses = allCourses || [];
      setCourses(loadedCourses);
      setCreatorApps(apps || []);
      setApprovedCreators(creators || []);
      setVerifiedCreatorsList(verified || []);
      setEnrollments(enrolls || []);
      setLastUpdated(new Date());

      if (loadedCourses.length > 0 && !selectedCourseForTopics) {
        setSelectedCourseForTopics(loadedCourses[0]);
      }
    } catch (err) {
      console.error('[UpskillAdmin] loadAllData error:', err);
      showToast('Notice: Loaded data from cache while syncing with Supabase.', 'info');
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadAllData();

    const handleCoursesUpdated = async () => {
      const c = await upskillService.getCourses();
      setCourses(c || []);
    };
    const handleAppsUpdated = async () => {
      const apps = await upskillService.getCreatorApplications();
      setCreatorApps(apps || []);
    };
    const handleEnrollmentsUpdated = async () => {
      const e = await upskillService.fetchEnrollmentsFromSupabase();
      setEnrollments(e || []);
    };

    window.addEventListener('nacos_upskill_courses_updated', handleCoursesUpdated);
    window.addEventListener('nacos_creator_applications_updated', handleAppsUpdated);
    window.addEventListener('nacos_upskill_enrollments_updated', handleEnrollmentsUpdated);

    return () => {
      window.removeEventListener('nacos_upskill_courses_updated', handleCoursesUpdated);
      window.removeEventListener('nacos_creator_applications_updated', handleAppsUpdated);
      window.removeEventListener('nacos_upskill_enrollments_updated', handleEnrollmentsUpdated);
    };
  }, []);

  // Load topics whenever selectedCourseForTopics changes
  useEffect(() => {
    if (selectedCourseForTopics?.id) {
      upskillService.getTopicsByCourse(selectedCourseForTopics.id)
        .then((t) => setTopics(t || []))
        .catch(() => setTopics([]));
    } else {
      setTopics([]);
    }
  }, [selectedCourseForTopics]);

  // ─── Filters & Search ───
  const [courseSearch, setCourseSearch] = useState('');
  const [courseLevelFilter, setCourseLevelFilter] = useState('all');
  const [courseTypeFilter, setCourseTypeFilter] = useState('all');

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (courseLevelFilter !== 'all') {
        const cLevel = (c.level || '').toLowerCase();
        if (!cLevel.includes(courseLevelFilter.toLowerCase())) return false;
      }
      if (courseTypeFilter === 'workshop' && !c.is_live_workshop) return false;
      if (courseTypeFilter === 'self-paced' && c.is_live_workshop) return false;
      if (courseSearch.trim()) {
        const q = courseSearch.toLowerCase();
        const matchTitle = (c.title || '').toLowerCase().includes(q);
        const matchDesc = (c.description || '').toLowerCase().includes(q);
        const matchCreator = (c.creator_name || '').toLowerCase().includes(q);
        const matchTag = (c.tags || []).some((t) => t.toLowerCase().includes(q));
        if (!matchTitle && !matchDesc && !matchCreator && !matchTag) return false;
      }
      return true;
    });
  }, [courses, courseSearch, courseLevelFilter, courseTypeFilter]);

  const liveWorkshops = useMemo(() => courses.filter((c) => c.is_live_workshop), [courses]);
  const pendingAppsCount = useMemo(() => (creatorApps || []).filter((a) => a.status === 'pending').length, [creatorApps]);

  // ─── Modal States ───
  // Course Create / Edit
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [isSavingCourse, setIsSavingCourse] = useState(false);
  const [courseFormData, setCourseFormData] = useState({
    title: '',
    description: '',
    level: 'Beginner',
    thumbnail: '',
    creator_name: '',
    tags: '',
    is_live_workshop: false,
    workshop_date: '',
    workshop_time: '',
    workshop_duration: '2 hours',
    workshop_venue: 'Google Meet / Virtual Studio',
    workshop_capacity: 100
  });

  const handleOpenCreateCourse = (asWorkshop = false) => {
    setEditingCourse(null);
    setCourseFormData({
      title: '',
      description: '',
      level: 'Beginner',
      thumbnail: 'https://res.cloudinary.com/a2mmcttn/image/upload/v1788569330/nacos/gallery/nacos2.jpg',
      creator_name: 'Open Source',
      tags: 'web-development, engineering, nacos',
      is_live_workshop: asWorkshop,
      workshop_date: asWorkshop ? new Date(Date.now() + 86400000 * 7).toISOString().split('T')[0] : '',
      workshop_time: asWorkshop ? '14:00' : '',
      workshop_duration: '2 hours',
      workshop_venue: 'Google Meet / Virtual Studio',
      workshop_capacity: 100
    });
    setIsCourseModalOpen(true);
  };

  const handleOpenEditCourse = (course) => {
    setEditingCourse(course);
    setCourseFormData({
      title: course.title || '',
      description: course.description || '',
      level: course.level || 'Beginner',
      thumbnail: course.thumbnail || '',
      creator_name: course.creator_name || adminSession?.name || '',
      tags: Array.isArray(course.tags) ? course.tags.join(', ') : course.tags || '',
      is_live_workshop: Boolean(course.is_live_workshop),
      workshop_date: course.workshop_date || '',
      workshop_time: course.workshop_time || '',
      workshop_duration: course.workshop_duration || '2 hours',
      workshop_venue: course.workshop_venue || 'Google Meet / Virtual Studio',
      workshop_capacity: course.workshop_capacity || 100
    });
    setIsCourseModalOpen(true);
  };

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    if (!courseFormData.title.trim()) {
      showToast('Please enter a course title.', 'error');
      return;
    }
    setIsSavingCourse(true);
    try {
      const payload = {
        title: courseFormData.title.trim(),
        description: courseFormData.description.trim(),
        level: courseFormData.level,
        thumbnail: courseFormData.thumbnail.trim(),
        creator_name: courseFormData.creator_name.trim(),
        tags: courseFormData.tags
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        is_live_workshop: courseFormData.is_live_workshop,
        workshop_date: courseFormData.is_live_workshop ? courseFormData.workshop_date : null,
        workshop_time: courseFormData.is_live_workshop ? courseFormData.workshop_time : null,
        workshop_duration: courseFormData.is_live_workshop ? courseFormData.workshop_duration : null,
        workshop_venue: courseFormData.is_live_workshop ? courseFormData.workshop_venue : null,
        workshop_capacity: courseFormData.is_live_workshop ? Number(courseFormData.workshop_capacity) || 100 : null
      };

      if (editingCourse) {
        await upskillService.updateCourse(editingCourse.id, payload);
        showToast(`Course "${payload.title}" updated successfully!`);
      } else {
        await upskillService.createCourse(payload);
        showToast(`New course "${payload.title}" created successfully!`);
      }

      const refreshed = await upskillService.getCourses();
      setCourses(refreshed || []);
      setIsCourseModalOpen(false);
    } catch (err) {
      showToast(err.message || 'Failed to save course.', 'error');
    } finally {
      setIsSavingCourse(false);
    }
  };

  const handleDeleteCourse = async (courseId, courseTitle) => {
    if (!window.confirm(`Are you sure you want to delete "${courseTitle}"? This cannot be undone.`)) return;
    try {
      await upskillService.deleteCourse(courseId);
      showToast(`Course "${courseTitle}" deleted.`);
      const refreshed = await upskillService.getCourses();
      setCourses(refreshed || []);
      if (selectedCourseForTopics?.id === courseId) {
        setSelectedCourseForTopics(refreshed?.[0] || null);
      }
    } catch (err) {
      showToast(err.message || 'Failed to delete course.', 'error');
    }
  };

  // Topic Create / Edit Modal
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState(null);
  const [isSavingTopic, setIsSavingTopic] = useState(false);
  const [topicFormData, setTopicFormData] = useState({
    title: '',
    video_url: '',
    duration: '15:00',
    summary_text: '',
    order_index: 1
  });

  const handleOpenCreateTopic = () => {
    if (!selectedCourseForTopics) {
      showToast('Please select a course first.', 'error');
      return;
    }
    setEditingTopic(null);
    setTopicFormData({
      title: '',
      video_url: '',
      duration: '15:00',
      summary_text: '',
      order_index: (topics?.length || 0) + 1
    });
    setIsTopicModalOpen(true);
  };

  const handleOpenEditTopic = (topic) => {
    setEditingTopic(topic);
    setTopicFormData({
      title: topic.title || '',
      video_url: topic.video_url || '',
      duration: topic.duration || '15:00',
      summary_text: topic.summary_text || '',
      order_index: topic.order_index || 1
    });
    setIsTopicModalOpen(true);
  };

  const handleSaveTopic = async (e) => {
    e.preventDefault();
    if (!selectedCourseForTopics) return;
    if (!topicFormData.title.trim()) {
      showToast('Please enter a lesson title.', 'error');
      return;
    }
    if (!topicFormData.video_url.trim()) {
      showToast('Please enter a YouTube video URL or ID.', 'error');
      return;
    }

    setIsSavingTopic(true);
    try {
      if (editingTopic) {
        await upskillService.updateTopic(editingTopic.id, {
          title: topicFormData.title.trim(),
          video_url: topicFormData.video_url.trim(),
          duration: topicFormData.duration || '15:00',
          summary_text: topicFormData.summary_text.trim(),
          order_index: Number(topicFormData.order_index) || 1
        });
        showToast(`Lesson "${topicFormData.title}" updated!`);
      } else {
        await upskillService.createTopic(selectedCourseForTopics.id, {
          title: topicFormData.title.trim(),
          video_url: topicFormData.video_url.trim(),
          duration: topicFormData.duration || '15:00',
          summary_text: topicFormData.summary_text.trim(),
          order_index: Number(topicFormData.order_index) || (topics.length + 1)
        });
        showToast('New lesson added to course!');
      }
      const refreshed = await upskillService.getTopicsByCourse(selectedCourseForTopics.id);
      setTopics(refreshed || []);
      setIsTopicModalOpen(false);
    } catch (err) {
      showToast(err.message || 'Failed to save lesson.', 'error');
    } finally {
      setIsSavingTopic(false);
    }
  };

  const handleDeleteTopic = async (topicId, topicTitle) => {
    if (!window.confirm(`Are you sure you want to delete lesson: "${topicTitle}"?`)) return;
    try {
      await upskillService.deleteTopic(topicId);
      showToast(`Lesson "${topicTitle}" deleted.`);
      const refreshed = await upskillService.getTopicsByCourse(selectedCourseForTopics.id);
      setTopics(refreshed || []);
    } catch (err) {
      showToast(err.message || 'Failed to delete lesson.', 'error');
    }
  };

  // Video Preview Modal
  const [previewVideoUrl, setPreviewVideoUrl] = useState(null);
  const [previewVideoTitle, setPreviewVideoTitle] = useState('');

  // Live Workshop Attendees Roster
  const [viewingWorkshopRoster, setViewingWorkshopRoster] = useState(null);
  const [rosterAttendees, setRosterAttendees] = useState([]);
  const [isLoadingRoster, setIsLoadingRoster] = useState(false);

  const handleOpenRoster = async (workshop) => {
    setViewingWorkshopRoster(workshop);
    setIsLoadingRoster(true);
    try {
      const roster = await upskillService.getWorkshopRoster(workshop.id);
      setRosterAttendees(roster || []);
    } catch (err) {
      setRosterAttendees([]);
    } finally {
      setIsLoadingRoster(false);
    }
  };

  // Creator Applications Review
  const handleReviewApplication = async (appId, status, applicantName) => {
    try {
      await upskillService.updateCreatorApplicationStatus(appId, status);
      showToast(`Application for ${applicantName} marked as ${status.toUpperCase()}!`);
      const [refreshedApps, refreshedCreators] = await Promise.all([
        upskillService.getCreatorApplications(),
        upskillService.getApprovedCreators()
      ]);
      setCreatorApps(refreshedApps || []);
      setApprovedCreators(refreshedCreators || []);
    } catch (err) {
      showToast(err.message || 'Failed to review application.', 'error');
    }
  };

  // Toggle Creator Verified Badge
  const handleToggleVerification = async (creator) => {
    const target = creator.id || creator.name || creator.email;
    const currentlyVerified = verifiedCreatorsList.some(
      (v) => String(v).toLowerCase() === String(target).toLowerCase()
    );
    try {
      const res = await upskillService.setCreatorVerification(target, !currentlyVerified);
      setVerifiedCreatorsList(res.updated_list || []);
      showToast(
        currentlyVerified
          ? `Removed verified badge for ${creator.name}`
          : `Granted verified badge to ${creator.name}`
      );
    } catch (err) {
      showToast('Failed to update verification.', 'error');
    }
  };

  // Assign Instructor Directly Modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignFormData, setAssignFormData] = useState({ name: '', email: '', specialization: '' });
  const [isAssigning, setIsAssigning] = useState(false);

  const handleAssignInstructor = async (e) => {
    e.preventDefault();
    if (!assignFormData.name.trim() || !assignFormData.email.trim()) {
      showToast('Please provide both name and email.', 'error');
      return;
    }
    setIsAssigning(true);
    try {
      await upskillService.assignCreatorDirectly({
        name: assignFormData.name.trim(),
        email: assignFormData.email.trim(),
        specialization: assignFormData.specialization.trim() || 'Technical Instructor'
      });
      showToast(`Assigned ${assignFormData.name} as an approved instructor!`);
      const refreshedCreators = await upskillService.getApprovedCreators();
      setApprovedCreators(refreshedCreators || []);
      setIsAssignModalOpen(false);
      setAssignFormData({ name: '', email: '', specialization: '' });
    } catch (err) {
      showToast('Failed to assign instructor.', 'error');
    } finally {
      setIsAssigning(false);
    }
  };

  // ─── Stat Cards Definitions (Matches PortalAdminDashboard) ───
  const statCards = [
    {
      title: 'Total Courses Catalog',
      value: courses.length,
      subtitle: `${courses.filter((c) => !c.is_live_workshop).length} Self-paced • ${liveWorkshops.length} Workshops`,
      icon: BookOpen,
      tab: 'courses'
    },
    {
      title: 'Curriculum Lessons',
      value: topics.length,
      subtitle: selectedCourseForTopics ? `In: ${selectedCourseForTopics.title.slice(0, 18)}...` : 'Structured Video Lectures',
      icon: Layers,
      tab: 'curriculum'
    },
    {
      title: 'Live Tech Workshops',
      value: liveWorkshops.length,
      subtitle: `${liveWorkshops.length > 0 ? 'Interactive Virtual Studios' : 'None scheduled currently'}`,
      icon: Video,
      tab: 'workshops'
    },
    {
      title: 'Approved Instructors',
      value: approvedCreators.length,
      subtitle: `${pendingAppsCount} Applications Pending Review`,
      icon: Users,
      tab: 'instructors'
    },
    {
      title: 'Student Enrolments',
      value: enrollments.length,
      subtitle: 'Active Learner Fellows',
      icon: GraduationCap,
      tab: 'learners'
    }
  ];

  return (
    <UpskillAdminLayout
      activeTab={activeTab}
      onTabChange={handleTabChange}
      badgeCounts={{
        courses: courses.length,
        topics: topics.length,
        workshops: liveWorkshops.length,
        instructors: approvedCreators.length,
        pendingApps: pendingAppsCount,
        learners: enrollments.length
      }}
      adminSession={adminSession}
      onRefresh={() => loadAllData()}
      isRefreshing={isRefreshing}
      lastUpdated={lastUpdated}
    >
      {/* ─── Top Notification Toast ─── */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 animate-in fade-in slide-in-from-top-3">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg border flex items-center gap-3 text-xs font-semibold ${
              toast.type === 'error'
                ? 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-200 dark:border-red-800'
                : toast.type === 'info'
                ? 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:border-blue-800'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            <span>{toast.message}</span>
            <button type="button" onClick={() => setToast(null)} className="ml-2 hover:opacity-75 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ─── Live Database Sync Bar (Standard NACOS Admin Pattern) ─── */}
      <div
        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isDark
            ? 'bg-[#0B132B]/80 border-blue-500/25 text-white'
            : 'bg-blue-50/70 border-blue-200 text-gray-900 shadow-xs'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
            <span className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#0056D2] dark:text-blue-400" />
              Supabase Cloud Database (Live)
            </span>
          </div>
          <span className="text-xs text-gray-400 dark:text-gray-500 hidden sm:inline">•</span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {lastUpdated ? `Synchronized at ${lastUpdated.toLocaleTimeString()}` : 'Connected and ready'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => loadAllData()}
          disabled={isRefreshing}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#07101E] border border-gray-200 dark:border-blue-500/30 text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-blue-950/40 transition-colors shadow-xs disabled:opacity-50 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#0056D2]' : 'text-gray-500'}`} />
          <span>Refresh Summary</span>
        </button>
      </div>

      {/* ─── Top KPI Metric Cards Grid (Portal Admin Pattern) ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {statCards.map((stat, i) => {
          const Icon = stat.icon;
          const isSelected = activeTab === stat.tab;
          return (
            <div
              key={stat.title}
              onClick={() => handleTabChange(stat.tab)}
              className={`p-5 rounded-2xl border transition-all hover:-translate-y-0.5 hover:border-[#0056D2] shadow-xs cursor-pointer block ${
                isSelected
                  ? 'border-[#0056D2] ring-2 ring-[#0056D2]/20'
                  : ''
              } ${
                isDark
                  ? i % 2 === 0
                    ? 'bg-[#0B132B]/70 border-blue-900/30 text-white'
                    : 'bg-[#07101E]/90 border-blue-900/20 text-white'
                  : i % 2 === 0
                  ? 'bg-white border-gray-200 text-gray-900'
                  : 'bg-gray-50/80 border-gray-200 text-gray-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 truncate">
                  {stat.title}
                </span>
                <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0056D2] dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
                  <Icon className="w-4 h-4" />
                </div>
              </div>

              <div className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight mt-3">
                {stat.value}
              </div>

              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-1.5 font-medium truncate">
                <TrendingUp className="w-3.5 h-3.5 text-[#0056D2] dark:text-blue-400 shrink-0" />
                <span>{stat.subtitle}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ─── Horizontal Quick Tab Pills ─── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-gray-200 dark:border-blue-900/30">
        {[
          { id: 'overview', label: 'Overview', icon: LayoutDashboard },
          { id: 'courses', label: 'Courses Catalog', icon: BookOpen, count: courses.length },
          { id: 'curriculum', label: 'Curriculum & Lessons', icon: Layers, count: topics.length },
          { id: 'workshops', label: 'Live Workshops', icon: Video, count: liveWorkshops.length },
          {
            id: 'instructors',
            label: 'Instructors & Review',
            icon: Users,
            badge: pendingAppsCount > 0 ? `${pendingAppsCount} new` : null
          },
          { id: 'learners', label: 'Learners & Enrolments', icon: GraduationCap, count: enrollments.length },
          { id: 'settings', label: 'System & Sync', icon: Sliders }
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#0056D2] text-white shadow-xs'
                  : isDark
                  ? 'text-gray-300 hover:text-white hover:bg-blue-950/40'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.badge ? (
                <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-amber-500 text-white animate-pulse">
                  {tab.badge}
                </span>
              ) : tab.count !== undefined ? (
                <span
                  className={`px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                  }`}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── TAB 1: OVERVIEW & KPIS ───────────────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Banner */}
          <div className="p-6 rounded-2xl bg-gradient-to-r from-[#0056D2] to-blue-700 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[var(--radius-control)] bg-white/15 text-xs font-bold uppercase tracking-wider mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Upskill Hub Operations Control</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black">NACOS Technical Education & Upskilling</h2>
              <p className="text-xs sm:text-sm text-blue-100 max-w-xl mt-1">
                Centrally orchestrate self-paced engineering curricula, live workshops, instructor verifications, and student skill badges.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenCreateCourse(false)}
                className="px-3.5 py-2 rounded-xl bg-white text-[#0056D2] text-xs font-bold hover:bg-blue-50 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Course</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenCreateCourse(true)}
                className="px-3.5 py-2 rounded-xl bg-blue-800/80 hover:bg-blue-800 text-white text-xs font-bold border border-white/20 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Schedule Workshop</span>
              </button>
            </div>
          </div>

          {/* Two-column overview layout */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Recent Courses Catalog Preview */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">Active Courses & Curricula</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Recently updated learning tracks in the department</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleTabChange('courses')}
                  className="text-xs font-bold text-[#0056D2] dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>View All ({courses.length})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/30 overflow-hidden shadow-xs divide-y divide-gray-100 dark:divide-blue-900/20">
                {courses.slice(0, 4).map((c) => (
                  <div key={c.id} className="p-4 flex items-center justify-between gap-4 hover:bg-gray-50/60 dark:hover:bg-blue-950/30 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={c.thumbnail || 'https://res.cloudinary.com/a2mmcttn/image/upload/v1788569330/nacos/gallery/nacos2.jpg'}
                        alt={c.title}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-gray-200 dark:border-blue-900/40"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold ${
                            c.level === 'Beginner'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0056D2] dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                              : c.level === 'Intermediate'
                              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                              : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-800'
                          }`}>
                            {c.level || 'General'}
                          </span>
                          {c.is_live_workshop && (
                            <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Workshop
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">{c.title}</h4>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                          Taught by {c.creator_name || 'NACOS Tech Fellow'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCourseForTopics(c);
                          handleTabChange('curriculum');
                        }}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0056D2] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 transition-colors cursor-pointer"
                      >
                        Lessons
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEditCourse(c)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
                        title="Edit course"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right 1 Col: Creator Applications & Quick Ecosystem Jumps */}
            <div className="space-y-6">
              {/* Creator Queue Card */}
              <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/30 p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#0056D2] dark:text-blue-400" />
                    <span>Instructor Applications</span>
                  </h3>
                  {pendingAppsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-amber-500 text-white">
                      {pendingAppsCount} Pending
                    </span>
                  )}
                </div>

                {creatorApps.filter((a) => a.status === 'pending').length === 0 ? (
                  <p className="text-xs text-gray-500 dark:text-gray-400 py-3 text-center">
                    All instructor applications reviewed. No pending approvals.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {creatorApps
                      .filter((a) => a.status === 'pending')
                      .slice(0, 3)
                      .map((app) => (
                        <div
                          key={app.id}
                          className="p-3 rounded-xl bg-gray-50 dark:bg-blue-950/30 border border-gray-200 dark:border-blue-900/40 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-gray-900 dark:text-white">{app.name}</span>
                            <span className="text-[10px] text-gray-500">{app.specialization || 'Instructor'}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleReviewApplication(app.id, 'approved', app.name)}
                              className="flex-1 py-1 rounded-lg text-xs font-bold bg-[#0056D2] text-white hover:bg-blue-700 transition-colors cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewApplication(app.id, 'rejected', app.name)}
                              className="px-3 py-1 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-blue-900/40 transition-colors cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleTabChange('instructors')}
                  className="w-full py-2 rounded-xl text-xs font-bold text-[#0056D2] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 transition-colors cursor-pointer text-center"
                >
                  Manage All Instructors
                </button>
              </div>

              {/* Quick Jump Ecosystem Card */}
              <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/30 p-5 space-y-3 shadow-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                  Quick Monorepo Links
                </h3>
                <div className="space-y-1.5 text-xs">
                  <a
                    href={urls.portalAdmin}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-2 rounded-xl text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-950/30 hover:text-[#138601] transition-colors"
                  >
                    <span>Student Portal Admin</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                  </a>
                  <a
                    href={urls.websiteAdmin}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-2 rounded-xl text-gray-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-purple-950/30 hover:text-purple-600 transition-colors"
                  >
                    <span>Website Content CMS</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                  </a>
                  <a
                    href={urls.electraAdmin}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-2 rounded-xl text-gray-700 dark:text-gray-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 hover:text-[#0056D2] transition-colors"
                  >
                    <span>ELECTRA Election Admin</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-60" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── TAB 2: COURSES CATALOG ───────────────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {activeTab === 'courses' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Action Header Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0B132B] border border-gray-200 dark:border-blue-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0056D2] dark:text-blue-400 mb-1">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Curricula Management</span>
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Courses & Learning Tracks Catalog</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Manage all departmental training modules, self-paced courses, and video tracks.
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleOpenCreateCourse(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0056D2] hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Create Course</span>
            </button>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="p-4 rounded-xl border bg-white dark:bg-[#0B132B] border-gray-200 dark:border-blue-900/30 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by title, instructor, or tags..."
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-xl text-xs bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
              />
              {courseSearch && (
                <button
                  type="button"
                  onClick={() => setCourseSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={courseLevelFilter}
                onChange={(e) => setCourseLevelFilter(e.target.value)}
                className="px-3 py-2 rounded-xl text-xs bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-700 dark:text-gray-300 focus:outline-none"
              >
                <option value="all">All Levels</option>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>

              <select
                value={courseTypeFilter}
                onChange={(e) => setCourseTypeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl text-xs bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-700 dark:text-gray-300 focus:outline-none"
              >
                <option value="all">All Formats</option>
                <option value="self-paced">Self-Paced Courses</option>
                <option value="workshop">Live Workshops</option>
              </select>

              <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 px-2">
                Showing {filteredCourses.length} of {courses.length}
              </span>
            </div>
          </div>

          {/* Courses Table (NACOS Admin Standard Table) */}
          <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/30 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50/80 dark:bg-[#07101E] border-b border-gray-200 dark:border-blue-900/40 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <tr>
                    <th className="py-3.5 px-4">Course Info</th>
                    <th className="py-3.5 px-4">Level & Format</th>
                    <th className="py-3.5 px-4">Instructor</th>
                    <th className="py-3.5 px-4">Tags</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-blue-900/20">
                  {filteredCourses.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="py-12 text-center text-gray-500 dark:text-gray-400">
                        No courses found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredCourses.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50/60 dark:hover:bg-blue-950/30 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={c.thumbnail || 'https://res.cloudinary.com/a2mmcttn/image/upload/v1788569330/nacos/gallery/nacos2.jpg'}
                              alt={c.title}
                              className="w-12 h-12 rounded-xl object-cover shrink-0 border border-gray-200 dark:border-blue-900/40"
                            />
                            <div>
                              <div className="font-bold text-gray-900 dark:text-white line-clamp-1">{c.title}</div>
                              <div className="text-[11px] text-gray-500 line-clamp-1 max-w-sm mt-0.5">{c.description}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1 items-start">
                            <span
                              className={`px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold ${
                                c.level === 'Beginner'
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0056D2] dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                                  : c.level === 'Intermediate'
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                                  : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-800'
                              }`}
                            >
                              {c.level || 'General'}
                            </span>
                            {c.is_live_workshop ? (
                              <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                Live Workshop
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-800">
                                Self-Paced
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-medium text-gray-900 dark:text-white">{c.creator_name || 'NACOS Tech Fellow'}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {(c.tags || []).slice(0, 3).map((tag, i) => (
                              <span key={i} className="px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-blue-950/60 text-gray-600 dark:text-blue-300 text-[10px]">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCourseForTopics(c);
                                handleTabChange('curriculum');
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0056D2] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 transition-colors cursor-pointer"
                              title="Curriculum Lessons"
                            >
                              Lessons
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditCourse(c)}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
                              title="Edit Course"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCourse(c.id, c.title)}
                              className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                              title="Delete Course"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── TAB 3: CURRICULUM & LESSONS ──────────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {activeTab === 'curriculum' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Header Card with Course Picker */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0B132B] border border-gray-200 dark:border-blue-900/30 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0056D2] dark:text-blue-400 mb-1">
                <Layers className="w-3.5 h-3.5" />
                <span>Curriculum Builder</span>
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Structured Course Lessons</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Manage step-by-step video lessons and learning material for each course.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Course Selector Dropdown */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-500">Selected Course:</span>
                <select
                  value={selectedCourseForTopics?.id || ''}
                  onChange={(e) => {
                    const match = courses.find((c) => c.id === e.target.value);
                    if (match) setSelectedCourseForTopics(match);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleOpenCreateTopic}
                disabled={!selectedCourseForTopics}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0056D2] hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Add Lesson</span>
              </button>
            </div>
          </div>

          {/* Active Course Card Overview */}
          {selectedCourseForTopics && (
            <div className="p-4 rounded-xl border bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/40 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src={selectedCourseForTopics.thumbnail || 'https://res.cloudinary.com/a2mmcttn/image/upload/v1788569330/nacos/gallery/nacos2.jpg'}
                  alt={selectedCourseForTopics.title}
                  className="w-12 h-12 rounded-xl object-cover border border-blue-200 dark:border-blue-900/40 shrink-0"
                />
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">{selectedCourseForTopics.title}</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {topics.length} Lessons Available • Instructor: {selectedCourseForTopics.creator_name || 'NACOS Tech Fellow'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Topics / Lessons List */}
          <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/30 overflow-hidden shadow-xs">
            {topics.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <Layers className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                <h4 className="text-sm font-bold text-gray-700 dark:text-gray-300">No lessons added to this course yet</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
                  Get started by adding the first lesson with video URL, duration, and learning summary.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreateTopic}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0056D2] text-white hover:bg-blue-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add First Lesson</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-blue-900/20">
                {topics.map((t, idx) => (
                  <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/60 dark:hover:bg-blue-950/30 transition-colors">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0056D2] dark:text-blue-400 border border-blue-200 dark:border-blue-900/40 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        {String(idx + 1).padStart(2, '0')}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-gray-900 dark:text-white">{t.title}</h4>
                          <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-blue-950/60 text-gray-600 dark:text-blue-300 text-[10px] flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {t.duration || '15:00'}
                          </span>
                        </div>
                        {t.summary_text && (
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 max-w-xl">
                            {t.summary_text}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                      {t.video_url && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewVideoUrl(t.video_url);
                            setPreviewVideoTitle(t.title);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 border border-red-200 dark:border-red-900/40 transition-colors flex items-center gap-1 cursor-pointer"
                          title="Preview Video"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenEditTopic(t)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
                        title="Edit Lesson"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTopic(t.id, t.title)}
                        className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                        title="Delete Lesson"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── TAB 4: LIVE WORKSHOPS ────────────────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {activeTab === 'workshops' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Action Header Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0B132B] border border-gray-200 dark:border-blue-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0056D2] dark:text-blue-400 mb-1">
                <Video className="w-3.5 h-3.5" />
                <span>Live Interactive Education</span>
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Scheduled Tech Workshops</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Organize hands-on bootcamps, interactive webinars, and virtual hackathons.
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleOpenCreateCourse(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0056D2] hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Schedule Workshop</span>
            </button>
          </div>

          {/* Workshops Grid */}
          {liveWorkshops.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/30 space-y-3">
              <Video className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
              <h4 className="text-sm font-bold text-gray-700 dark:text-gray-300">No Live Workshops Scheduled</h4>
              <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
                Schedule an upcoming technical workshop to allow student fellows to register and attend live sessions.
              </p>
              <button
                type="button"
                onClick={() => handleOpenCreateCourse(true)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0056D2] text-white hover:bg-blue-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Schedule Now</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {liveWorkshops.map((w) => (
                <div
                  key={w.id}
                  className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/30 overflow-hidden shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-40">
                      <img
                        src={w.thumbnail || 'https://res.cloudinary.com/a2mmcttn/image/upload/v1788569330/nacos/gallery/nacos2.jpg'}
                        alt={w.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 rounded-[var(--radius-control)] text-[10px] font-bold bg-emerald-500 text-white flex items-center gap-1 shadow-md">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          Live Interactive
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-3">
                      <h3 className="text-sm font-bold text-gray-900 dark:text-white line-clamp-1">{w.title}</h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">{w.description}</p>

                      <div className="space-y-1.5 pt-2 border-t border-gray-100 dark:border-blue-900/30 text-xs text-gray-600 dark:text-gray-300">
                        {w.workshop_date && (
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-[#0056D2]" />
                            <span>
                              {new Date(w.workshop_date).toLocaleDateString(undefined, {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric'
                              })}
                            </span>
                          </div>
                        )}
                        {w.workshop_time && (
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-[#0056D2]" />
                            <span>
                              {w.workshop_time} ({w.workshop_duration || '2 hours'})
                            </span>
                          </div>
                        )}
                        {w.workshop_venue && (
                          <div className="flex items-center gap-2">
                            <MapPin className="w-3.5 h-3.5 text-[#0056D2]" />
                            <span className="truncate">{w.workshop_venue}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-gray-50/70 dark:bg-[#07101E] border-t border-gray-100 dark:border-blue-900/30 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenRoster(w)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#0056D2] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-blue-200 dark:border-blue-800/60 transition-colors cursor-pointer"
                    >
                      View Attendees
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEditCourse(w)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer"
                        title="Edit Workshop"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCourse(w.id, w.title)}
                        className="p-1.5 rounded-lg text-red-500 hover:text-red-700 transition-colors cursor-pointer"
                        title="Cancel Workshop"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── TAB 5: INSTRUCTORS & REVIEWS ─────────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {activeTab === 'instructors' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Action Header Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0B132B] border border-gray-200 dark:border-blue-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0056D2] dark:text-blue-400 mb-1">
                <Users className="w-3.5 h-3.5" />
                <span>Instructor Directory & Verification</span>
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Technical Educators & Creators</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Review instructor applications, grant verification badges, and directly assign course instructors.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsAssignModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0056D2] hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Assign Instructor</span>
            </button>
          </div>

          {/* Pending Applications Review Panel */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <span>Pending Instructor Applications</span>
              {pendingAppsCount > 0 && (
                <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-amber-500 text-white">
                  {pendingAppsCount} Action Required
                </span>
              )}
            </h3>

            {creatorApps.filter((a) => a.status === 'pending').length === 0 ? (
              <div className="p-6 rounded-2xl bg-white dark:bg-[#0B132B] border border-gray-200 dark:border-blue-900/30 text-center text-xs text-gray-500 dark:text-gray-400">
                All creator applications are up to date. No pending reviews.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {creatorApps
                  .filter((a) => a.status === 'pending')
                  .map((app) => (
                    <div
                      key={app.id}
                      className="p-5 rounded-2xl bg-white dark:bg-[#0B132B] border border-amber-200 dark:border-amber-900/40 space-y-3 shadow-xs"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-gray-900 dark:text-white">{app.name}</h4>
                          <p className="text-xs text-[#0056D2] dark:text-blue-400">{app.specialization || 'Technical Instructor'}</p>
                          <p className="text-[11px] text-gray-500">{app.email}</p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          Pending
                        </span>
                      </div>

                      {app.bio && (
                        <p className="text-xs text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-blue-950/30 p-2.5 rounded-xl">
                          {app.bio}
                        </p>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleReviewApplication(app.id, 'approved', app.name)}
                          className="flex-1 py-1.5 rounded-xl text-xs font-bold bg-[#0056D2] hover:bg-blue-700 text-white transition-colors cursor-pointer"
                        >
                          Approve Instructor
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewApplication(app.id, 'rejected', app.name)}
                          className="px-4 py-1.5 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 border border-red-200 dark:border-red-900/40 transition-colors cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Approved Instructors Directory */}
          <div className="space-y-3 pt-4">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Active Departmental Instructors</h3>
            <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/30 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50/80 dark:bg-[#07101E] border-b border-gray-200 dark:border-blue-900/40 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    <tr>
                      <th className="py-3.5 px-4">Instructor</th>
                      <th className="py-3.5 px-4">Specialization</th>
                      <th className="py-3.5 px-4">Verification Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-blue-900/20">
                    {approvedCreators.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="py-12 text-center text-gray-500 dark:text-gray-400">
                          No approved instructors registered yet. Use &ldquo;+ Assign Instructor&rdquo; or review pending applications.
                        </td>
                      </tr>
                    ) : (
                      approvedCreators.map((inst, i) => {
                      const isVerified = verifiedCreatorsList.some(
                        (v) => String(v).toLowerCase() === String(inst.id || inst.name || inst.email).toLowerCase()
                      );
                      return (
                        <tr key={i} className="hover:bg-gray-50/60 dark:hover:bg-blue-950/30 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-[#0056D2] text-white font-bold flex items-center justify-center text-xs">
                                {(inst.name || 'IN').slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                                  <span>{inst.name}</span>
                                  {isVerified && (
                                    <ShieldCheck className="w-3.5 h-3.5 text-[#0056D2] dark:text-blue-400" title="Verified Creator" />
                                  )}
                                </div>
                                <div className="text-[11px] text-gray-500">{inst.email}</div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="text-gray-700 dark:text-gray-300 font-medium">
                              {inst.specialization || 'Technical Instructor'}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2.5 py-1 rounded-[var(--radius-control)] text-xs font-semibold ${
                                isVerified
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0056D2] dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                              }`}
                            >
                              {isVerified ? 'Verified Creator' : 'Standard Instructor'}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleVerification(inst)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0056D2] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 transition-colors cursor-pointer"
                            >
                              {isVerified ? 'Revoke Verified' : 'Grant Verified'}
                            </button>
                          </td>
                        </tr>
                      );
                    }))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── TAB 6: LEARNERS & ENROLMENTS ─────────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {activeTab === 'learners' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Action Header Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0B132B] border border-gray-200 dark:border-blue-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0056D2] dark:text-blue-400 mb-1">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Student Engagement</span>
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Active Learners & Course Enrolments</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Track real-time student course progress, workshop registrations, and technical certifications.
              </p>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0056D2] dark:text-blue-400 border border-blue-200 dark:border-blue-800/60 text-xs font-bold">
              {enrollments.length} Total Enrolments
            </div>
          </div>

          {/* Enrolments Table */}
          <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/30 overflow-hidden shadow-xs">
            {enrollments.length === 0 ? (
              <div className="p-12 text-center text-xs text-gray-500 dark:text-gray-400 space-y-2">
                <GraduationCap className="w-8 h-8 mx-auto text-gray-400" />
                <p>No student enrolments recorded in this academic session yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50/80 dark:bg-[#07101E] border-b border-gray-200 dark:border-blue-900/40 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    <tr>
                      <th className="py-3.5 px-4">Student</th>
                      <th className="py-3.5 px-4">Course</th>
                      <th className="py-3.5 px-4">Enrolled Date</th>
                      <th className="py-3.5 px-4">Progress</th>
                      <th className="py-3.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-blue-900/20">
                    {enrollments.map((enr, i) => (
                      <tr key={i} className="hover:bg-gray-50/60 dark:hover:bg-blue-950/30 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-gray-900 dark:text-white">
                          {enr.student_name || enr.user_id || 'Student Fellow'}
                        </td>
                        <td className="py-3.5 px-4 text-gray-700 dark:text-gray-300 font-medium">
                          {enr.course_title || 'Web Engineering'}
                        </td>
                        <td className="py-3.5 px-4 text-gray-500">
                          {enr.enrolled_at ? new Date(enr.enrolled_at).toLocaleDateString() : 'Active'}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="w-32 bg-gray-100 dark:bg-gray-800 rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-[#0056D2] h-full rounded-full"
                              style={{ width: `${enr.progress_percent || 30}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="px-2 py-0.5 rounded-[var(--radius-control)] text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                            Enrolled
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── TAB 7: SYSTEM & SYNC ─────────────────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {activeTab === 'settings' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Header Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0B132B] border border-gray-200 dark:border-blue-900/30 shadow-xs">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0056D2] dark:text-blue-400 mb-1">
              <Sliders className="w-3.5 h-3.5" />
              <span>System & Architecture</span>
            </div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">Upskill Admin System Status</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Technical diagnostics, Supabase cloud synchronization, and centralized administrative controls.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-white dark:bg-[#0B132B] border border-gray-200 dark:border-blue-900/30 space-y-4 shadow-xs">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Database className="w-4 h-4 text-[#0056D2]" />
                <span>Supabase Live Sync Diagnostics</span>
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-blue-900/30">
                  <span className="text-gray-500">Database Engine</span>
                  <span className="font-semibold text-gray-900 dark:text-white">Supabase PostgreSQL 15</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-blue-900/30">
                  <span className="text-gray-500">Courses Count</span>
                  <span className="font-semibold text-gray-900 dark:text-white">{courses.length}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-blue-900/30">
                  <span className="text-gray-500">Active Workshops</span>
                  <span className="font-semibold text-gray-900 dark:text-white">{liveWorkshops.length}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-blue-900/30">
                  <span className="text-gray-500">Last Database Sync</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {lastUpdated ? lastUpdated.toLocaleTimeString() : 'Connected'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  loadAllData();
                  showToast('Live Supabase data refreshed!');
                }}
                className="w-full py-2 rounded-xl text-xs font-bold bg-[#0056D2] hover:bg-blue-700 text-white transition-colors cursor-pointer"
              >
                Force Cloud Re-sync
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-[#0B132B] border border-gray-200 dark:border-blue-900/30 space-y-4 shadow-xs">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0056D2]" />
                <span>Monorepo Deployment URLs</span>
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between items-center py-1.5 border-b border-gray-100 dark:border-blue-900/30">
                  <span className="text-gray-500">Upskill Admin App</span>
                  <code className="text-[11px] text-[#0056D2]">{urls.upskillAdmin}</code>
                </div>
                <div className="flex justify-between items-center py-1.5 border-b border-gray-100 dark:border-blue-900/30">
                  <span className="text-gray-500">Upskill Hub Public</span>
                  <code className="text-[11px] text-[#0056D2]">{urls.upskillHub}</code>
                </div>
                <div className="flex justify-between items-center py-1.5 border-b border-gray-100 dark:border-blue-900/30">
                  <span className="text-gray-500">Portal Admin</span>
                  <code className="text-[11px] text-[#138601]">{urls.portalAdmin}</code>
                </div>
                <div className="flex justify-between items-center py-1.5 border-b border-gray-100 dark:border-blue-900/30">
                  <span className="text-gray-500">Website CMS</span>
                  <code className="text-[11px] text-purple-600">{urls.websiteAdmin}</code>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── MODAL: CREATE / EDIT COURSE OR WORKSHOP ──────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {isCourseModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/40 max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-blue-900/30 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#0056D2]" />
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  {editingCourse
                    ? `Edit Course: ${editingCourse.title}`
                    : courseFormData.is_live_workshop
                    ? 'Schedule Live Workshop'
                    : 'Create New Course'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCourseModalOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCourse} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Course Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Modern Fullstack React & Node.js"
                  value={courseFormData.title}
                  onChange={(e) => setCourseFormData({ ...courseFormData, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Description *</label>
                <textarea
                  rows="3"
                  required
                  placeholder="Detailed course curriculum summary..."
                  value={courseFormData.description}
                  onChange={(e) => setCourseFormData({ ...courseFormData, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Proficiency Level</label>
                  <select
                    value={courseFormData.level}
                    onChange={(e) => setCourseFormData({ ...courseFormData, level: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                  >
                    <option value="Beginner">Beginner (100L - 200L)</option>
                    <option value="Intermediate">Intermediate (300L)</option>
                    <option value="Advanced">Advanced (400L - 500L)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Instructor / Fellow</label>
                  <input
                    type="text"
                    placeholder="Instructor Name"
                    value={courseFormData.creator_name}
                    onChange={(e) => setCourseFormData({ ...courseFormData, creator_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Thumbnail Cloudinary URL</label>
                <input
                  type="url"
                  placeholder="https://res.cloudinary.com/..."
                  value={courseFormData.thumbnail}
                  onChange={(e) => setCourseFormData({ ...courseFormData, thumbnail: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Tags (Comma-separated)</label>
                <input
                  type="text"
                  placeholder="react, tailwind, typescript, fullstack"
                  value={courseFormData.tags}
                  onChange={(e) => setCourseFormData({ ...courseFormData, tags: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                />
              </div>

              {/* Live Workshop Toggle & Schedule Fields */}
              <div className="pt-2 border-t border-gray-100 dark:border-blue-900/30">
                <label className="flex items-center gap-2 cursor-pointer mb-3">
                  <input
                    type="checkbox"
                    checked={courseFormData.is_live_workshop}
                    onChange={(e) => setCourseFormData({ ...courseFormData, is_live_workshop: e.target.checked })}
                    className="w-4 h-4 rounded text-[#0056D2] focus:ring-[#0056D2]"
                  />
                  <span className="font-bold text-gray-900 dark:text-white">This is a Live Interactive Workshop</span>
                </label>

                {courseFormData.is_live_workshop && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40">
                    <div>
                      <label className="block font-medium text-gray-700 dark:text-gray-300 mb-1">Workshop Date</label>
                      <input
                        type="date"
                        value={courseFormData.workshop_date}
                        onChange={(e) => setCourseFormData({ ...courseFormData, workshop_date: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-gray-700 dark:text-gray-300 mb-1">Start Time</label>
                      <input
                        type="time"
                        value={courseFormData.workshop_time}
                        onChange={(e) => setCourseFormData({ ...courseFormData, workshop_time: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-gray-700 dark:text-gray-300 mb-1">Duration</label>
                      <input
                        type="text"
                        placeholder="2 hours"
                        value={courseFormData.workshop_duration}
                        onChange={(e) => setCourseFormData({ ...courseFormData, workshop_duration: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-gray-700 dark:text-gray-300 mb-1">Venue / Link</label>
                      <input
                        type="text"
                        placeholder="Google Meet / Studio"
                        value={courseFormData.workshop_venue}
                        onChange={(e) => setCourseFormData({ ...courseFormData, workshop_venue: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 dark:border-blue-900/30">
                <button
                  type="button"
                  onClick={() => setIsCourseModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-blue-950/40 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCourse}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0056D2] hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingCourse ? 'Saving...' : editingCourse ? 'Update Course' : 'Create Course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── MODAL: CREATE / EDIT TOPIC (LESSON) ──────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {isTopicModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/40 max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-blue-900/30 pb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0056D2]" />
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  {editingTopic ? `Edit Lesson: ${editingTopic.title}` : `Add Lesson to ${selectedCourseForTopics?.title}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTopicModalOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTopic} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Lesson Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 01. Introduction to Component Architecture"
                  value={topicFormData.title}
                  onChange={(e) => setTopicFormData({ ...topicFormData, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  YouTube Video URL or Video ID *
                </label>
                <input
                  type="text"
                  required
                  placeholder="https://www.youtube.com/watch?v=dQw4w9WgXcQ or dQw4w9WgXcQ"
                  value={topicFormData.video_url}
                  onChange={(e) => setTopicFormData({ ...topicFormData, video_url: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Duration (MM:SS)</label>
                  <input
                    type="text"
                    placeholder="18:45"
                    value={topicFormData.duration}
                    onChange={(e) => setTopicFormData({ ...topicFormData, duration: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Order Index</label>
                  <input
                    type="number"
                    min="1"
                    value={topicFormData.order_index}
                    onChange={(e) => setTopicFormData({ ...topicFormData, order_index: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Lesson Summary & Key Concepts</label>
                <textarea
                  rows="3"
                  placeholder="Brief takeaways, prerequisites, or code snippets..."
                  value={topicFormData.summary_text}
                  onChange={(e) => setTopicFormData({ ...topicFormData, summary_text: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 dark:border-blue-900/30">
                <button
                  type="button"
                  onClick={() => setIsTopicModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-blue-950/40 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingTopic}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0056D2] hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingTopic ? 'Saving...' : editingTopic ? 'Update Lesson' : 'Add Lesson'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── MODAL: VIDEO PREVIEW PLAYER ──────────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {previewVideoUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-black rounded-2xl border border-gray-800 max-w-3xl w-full overflow-hidden shadow-2xl space-y-3 p-4">
            <div className="flex items-center justify-between text-white pb-2 border-b border-gray-800">
              <h3 className="text-sm font-bold truncate max-w-md">{previewVideoTitle || 'Video Lecture Preview'}</h3>
              <button
                type="button"
                onClick={() => setPreviewVideoUrl(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${getYouTubeVideoId(previewVideoUrl)}?autoplay=1`}
                title="Lesson Preview"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── MODAL: WORKSHOP ATTENDEES ROSTER ─────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {viewingWorkshopRoster && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/40 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-blue-900/30 pb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">Workshop Attendees Roster</h3>
                <p className="text-xs text-gray-500">{viewingWorkshopRoster.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingWorkshopRoster(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isLoadingRoster ? (
              <div className="py-8 text-center text-xs text-gray-500">Loading attendee roster...</div>
            ) : rosterAttendees.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-500">No students registered yet for this workshop.</div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {rosterAttendees.map((att, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-gray-50 dark:bg-blue-950/30 flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-900 dark:text-white">{att.name || att.email}</span>
                    <span className="text-[10px] text-gray-500">{att.registered_at || 'Registered'}</span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setViewingWorkshopRoster(null)}
              className="w-full py-2 rounded-xl text-xs font-bold bg-[#0056D2] text-white hover:bg-blue-700 transition-colors cursor-pointer"
            >
              Close Roster
            </button>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────── */}
      {/* ─── MODAL: DIRECT ASSIGN INSTRUCTOR ──────────────────── */}
      {/* ───────────────────────────────────────────────────────── */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B132B] rounded-2xl border border-gray-200 dark:border-blue-900/40 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-blue-900/30 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0056D2]" />
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">Directly Assign Instructor</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignInstructor} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Chinemerem Eze"
                  value={assignFormData.name}
                  onChange={(e) => setAssignFormData({ ...assignFormData, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Institutional Email *</label>
                <input
                  type="email"
                  required
                  placeholder="chinemerem@futo.edu.ng"
                  value={assignFormData.email}
                  onChange={(e) => setAssignFormData({ ...assignFormData, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Technical Specialization</label>
                <input
                  type="text"
                  placeholder="e.g. Cloud Infrastructure & DevOps"
                  value={assignFormData.specialization}
                  onChange={(e) => setAssignFormData({ ...assignFormData, specialization: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#07101E] border border-gray-200 dark:border-blue-900/40 text-gray-900 dark:text-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 dark:border-blue-900/30">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-blue-950/40 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAssigning}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0056D2] hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isAssigning ? 'Assigning...' : 'Assign Instructor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </UpskillAdminLayout>
  );
}
