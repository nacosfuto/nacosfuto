import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { BookOpen, Lock, Mail, ArrowRight, AlertCircle, ShieldCheck } from "lucide-react";
import { authService } from "../services/authService";

const INSTRUCTOR_SESSION_KEY = "nacos_upskill_instructor_session";

// eslint-disable-next-line react-refresh/only-export-components
export function getInstructorSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(INSTRUCTOR_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function clearInstructorSession() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(INSTRUCTOR_SESSION_KEY);
  } catch { /* ignore */ }
}

function isApprovedInstructorAccount(user) {
  if (!user) return false;
  if (
    user.role === "creator" ||
    user.user_metadata?.role === "creator" ||
    user.isCreator ||
    user.role === "super_admin" ||
    user.role === "admin"
  ) {
    return true;
  }
  try {
    const raw = localStorage.getItem("nacos_approved_creators_db");
    if (raw) {
      const list = JSON.parse(raw);
      return list.some(
        (c) =>
          (user.email && c.email?.toLowerCase() === user.email.toLowerCase()) ||
          (user.id && String(c.user_id) === String(user.id))
      );
    }
  } catch { /* ignore */ }
  return false;
}

export function InstructorLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (getInstructorSession()) {
      navigate("/instructor", { replace: true });
    }
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Please enter your instructor email and password.");
      return;
    }

    setLoading(true);
    try {
      const result = await authService.login(email.trim(), password);
      if (!result?.success || !result.user) {
        setError(result?.error || "Invalid credentials. Please verify and try again.");
        return;
      }

      if (!isApprovedInstructorAccount(result.user)) {
        setError(
          "This account is not yet approved as an instructor. Apply through Creator Studio to get Super Admin approval."
        );
        return;
      }

      const instructorSession = {
        id: result.user.id,
        email: result.user.email,
        full_name:
          result.user.user_metadata?.full_name ||
          result.user.name ||
          email.split("@")[0],
        role: "instructor",
        signed_in_at: new Date().toISOString()
      };

      localStorage.setItem(INSTRUCTOR_SESSION_KEY, JSON.stringify(instructorSession));
      navigate("/instructor", { replace: true });
    } catch (err) {
      setError(err.message || "Could not sign in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f7fc] dark:bg-[#040b16] flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-md bg-white dark:bg-[#07101e] border border-gray-200 dark:border-[#0056D2]/30 rounded-2xl shadow-xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#0056D2]/10 text-[#0056D2] dark:text-[#1d72fe] flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#07101e] dark:text-white tracking-tight">
            Instructor Workspace
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-blue-200/70">
            Separate sign-in for approved instructors to upload and manage their courses.
          </p>
        </div>

        <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-[#0056D2]/10 border border-blue-200/70 dark:border-[#0056D2]/30 flex items-start gap-2 text-[11px] text-[#0056D2] dark:text-blue-200">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            This workspace is separate from your student learning profile, even if you use the same email. Courses submitted here are reviewed by the Super Admin before publishing.
          </span>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-blue-100 mb-1.5">
              Instructor Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="instructor@example.com"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-gray-300 dark:border-[#0056D2]/40 bg-white dark:bg-[#040b16] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-blue-100 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-gray-300 dark:border-[#0056D2]/40 bg-white dark:bg-[#040b16] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#0056D2] hover:bg-[#0043aa] text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>{loading ? "Signing In..." : "Sign In as Instructor"}</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <div className="pt-4 border-t border-gray-100 dark:border-[#0056D2]/20 flex flex-col gap-2 text-center text-xs text-gray-500 dark:text-blue-200/70">
          <p>
            Not an approved instructor yet?{" "}
            <Link to="/create-course" className="text-[#0056D2] dark:text-[#1d72fe] font-bold hover:underline">
              Apply via Creator Studio
            </Link>
          </p>
          <Link to="/" className="hover:text-[#0056D2] dark:hover:text-white transition-colors">
            ← Back to Upskill Hub
          </Link>
        </div>
      </div>
    </div>
  );
}

export default InstructorLoginPage;
