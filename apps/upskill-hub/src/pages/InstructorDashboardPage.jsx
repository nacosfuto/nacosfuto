import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Plus,
  BookOpen,
  Clock,
  CheckCircle2,
  LogOut,
  ArrowLeft,
  Eye,
  Edit3
} from "lucide-react";
import { useCourseStore } from "../stores/courseStore";
import { getInstructorSession, clearInstructorSession } from "./InstructorLoginPage";

export function InstructorDashboardPage() {
  const navigate = useNavigate();
  const [instructor, setInstructor] = useState(() => getInstructorSession());
  const { allCourses, fetchAllCourses } = useCourseStore();

  useEffect(() => {
    const session = getInstructorSession();
    if (!session) {
      navigate("/instructor/login", { replace: true });
      return;
    }
    setInstructor(session);
    fetchAllCourses?.();
  }, [navigate, fetchAllCourses]);

  const myCourses = useMemo(() => {
    if (!instructor || !Array.isArray(allCourses)) return [];
    const emailLower = String(instructor.email || "").toLowerCase();
    const idStr = String(instructor.id || "");
    return allCourses.filter((c) => {
      const cEmail = String(c.instructor_email || c.creator_email || "").toLowerCase();
      const cId = String(c.instructor_id || c.creator_id || c.created_by || "");
      return (emailLower && cEmail === emailLower) || (idStr && cId === idStr);
    });
  }, [allCourses, instructor]);

  const publishedCount = myCourses.filter(
    (c) => c.status === "published" || c.is_published === true || c.approved === true
  ).length;
  const pendingCount = myCourses.filter(
    (c) => c.status === "pending" || c.status === "pending_approval" || c.approved === false
  ).length;

  const handleSignOutInstructor = () => {
    clearInstructorSession();
    navigate("/instructor/login", { replace: true });
  };

  if (!instructor) return null;

  return (
    <div className="min-h-screen bg-[#f4f7fc] dark:bg-[#040b16] text-gray-900 dark:text-white font-sans">
      {/* Standalone Instructor Header */}
      <header className="bg-white dark:bg-[#07101e] border-b border-gray-200 dark:border-[#0056D2]/30 sticky top-0 z-30">
        <div className="site-container h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0056D2] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold truncate">
                Instructor Workspace
              </h1>
              <p className="text-[11px] text-gray-500 dark:text-blue-200/70 truncate">
                {instructor.full_name} &bull; {instructor.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 dark:border-[#0056D2]/30 hover:bg-gray-50 dark:hover:bg-[#0056D2]/10 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Learner View</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOutInstructor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit Instructor</span>
            </button>
          </div>
        </div>
      </header>

      <main className="site-container py-8 space-y-6">
        {/* Top Summary & Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Your Attached Courses
            </h2>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-blue-200/70 mt-0.5">
              Upload new courses here. Submitted courses are reviewed and approved by the Super Admin before going live.
            </p>
          </div>

          <Link
            to="/create-course"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0056D2] hover:bg-[#0043aa] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Upload New Course</span>
          </Link>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-xl bg-white dark:bg-[#07101e] border border-gray-200 dark:border-[#0056D2]/25 space-y-1">
            <span className="text-xs font-semibold text-gray-500 dark:text-blue-200/70">Total Courses</span>
            <p className="text-2xl font-extrabold">{myCourses.length}</p>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-[#07101e] border border-gray-200 dark:border-[#0056D2]/25 space-y-1">
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Published / Approved</span>
            <p className="text-2xl font-extrabold">{publishedCount}</p>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-[#07101e] border border-gray-200 dark:border-[#0056D2]/25 space-y-1">
            <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Pending Super Admin Review</span>
            <p className="text-2xl font-extrabold">{pendingCount}</p>
          </div>
        </div>

        {/* Courses List */}
        {myCourses.length === 0 ? (
          <div className="p-12 rounded-2xl bg-white dark:bg-[#07101e] border border-dashed border-gray-300 dark:border-[#0056D2]/30 text-center space-y-3">
            <BookOpen className="w-10 h-10 mx-auto text-[#0056D2]/60" />
            <h3 className="text-base font-bold">No courses attached yet</h3>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-blue-200/70 max-w-md mx-auto">
              Start by uploading your first course in the Instructor Studio. Once submitted, the Super Admin will review and approve it for learners.
            </p>
            <Link
              to="/create-course"
              className="inline-flex items-center gap-2 mt-2 px-5 py-2.5 rounded-lg bg-[#0056D2] hover:bg-[#0043aa] text-white text-xs font-bold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Course</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {myCourses.map((course) => {
              const isPublished =
                course.status === "published" || course.is_published === true || course.approved === true;
              return (
                <div
                  key={course.id}
                  className="p-5 rounded-xl bg-white dark:bg-[#07101e] border border-gray-200 dark:border-[#0056D2]/25 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                          isPublished
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        {isPublished ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        <span>{isPublished ? "Approved & Live" : "Pending Approval"}</span>
                      </span>
                      <span className="text-[11px] font-semibold text-gray-500 dark:text-blue-200/60">
                        {course.level || "Beginner"}
                      </span>
                    </div>

                    <h3 className="font-bold text-sm sm:text-base line-clamp-2">
                      {course.title}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-blue-200/70 line-clamp-2">
                      {course.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-[#0056D2]/20">
                    <Link
                      to={`/courses/${course.id}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-[#040b16] hover:bg-gray-200 dark:hover:bg-[#0056D2]/20 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </Link>
                    <Link
                      to="/create-course"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-[#0056D2]/10 text-[#0056D2] dark:text-[#1d72fe] hover:bg-[#0056D2]/20 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Manage</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default InstructorDashboardPage;
