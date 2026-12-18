import { create } from 'zustand';

const readStoredStudent = () => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem('nacos_user');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

/**
 * Shared Zustand store for the authenticated student profile.
 * Eliminates duplicate localStorage.getItem('nacos_user') + event listeners across pages.
 */
export const useStudentSessionStore = create((set) => ({
  user: readStoredStudent(),
  setUser: (nextUser) => {
    const resolved = nextUser || {};
    if (typeof window !== 'undefined') {
      try {
        if (resolved && Object.keys(resolved).length > 0) {
          localStorage.setItem('nacos_user', JSON.stringify(resolved));
        } else {
          localStorage.removeItem('nacos_user');
        }
      } catch (_) {}
    }
    set({ user: resolved });
  },
  syncFromStorage: () => {
    set({ user: readStoredStudent() });
  },
  clearUser: () => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('nacos_user');
      } catch (_) {}
    }
    set({ user: {} });
  }
}));

if (typeof window !== 'undefined') {
  const handleSync = () => {
    useStudentSessionStore.getState().syncFromStorage();
  };
  window.addEventListener('storage', handleSync);
  window.addEventListener('nacos_user_updated', handleSync);
}
