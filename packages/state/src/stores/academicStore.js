import { create } from 'zustand';

/**
 * Shared Zustand store for active academic session & semester across Portal & Website.
 */
export const useAcademicStore = create((set) => ({
  activeSession: null,
  activeSemester: null,
  setAcademicSettings: ({ academicSession, activeSemester }) =>
    set((state) => ({
      activeSession: academicSession || state.activeSession,
      activeSemester: activeSemester || state.activeSemester
    })),
  setActiveSession: (activeSession) => set({ activeSession }),
  setActiveSemester: (activeSemester) => set({ activeSemester })
}));
