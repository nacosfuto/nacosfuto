import { create } from 'zustand';

/**
 * Shared Zustand store for Electra live election UI state (selected election, live ping, pulse highlights).
 */
export const useElectionUIStore = create((set) => ({
  activeElection: null,
  lastLivePing: null,
  recentUpdates: {},
  setActiveElection: (activeElection) => set({ activeElection }),
  recordRealtimePing: (candidateIds = []) =>
    set((state) => {
      const now = Date.now();
      const nextUpdates = { ...state.recentUpdates };
      candidateIds.forEach((id) => {
        if (id) nextUpdates[id] = now;
      });
      return {
        lastLivePing: new Date(),
        recentUpdates: nextUpdates
      };
    }),
  clearElectionState: () =>
    set({
      activeElection: null,
      lastLivePing: null,
      recentUpdates: {}
    })
}));
