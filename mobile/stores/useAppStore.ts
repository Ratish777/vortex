import { create } from 'zustand';

export type ViewMode = 'tile' | 'list';
export type ThemeMode = 'system' | 'light' | 'dark';
export type DeskTab = 'sources' | 'chat' | 'studio';

export interface SessionUser {
  uid: string;
  email: string;
  name: string;
  emailVerified?: boolean;
}

interface AppState {
  viewMode: ViewMode;
  themeMode: ThemeMode;
  activeDeskTab: DeskTab;
  user: SessionUser | null;
  authReady: boolean;
  prefillEmail: string;
  setViewMode: (mode: ViewMode) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setActiveDeskTab: (tab: DeskTab) => void;
  setUser: (user: SessionUser | null) => void;
  setAuthReady: (ready: boolean) => void;
  setPrefillEmail: (email: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  viewMode: 'tile',
  themeMode: 'system',
  activeDeskTab: 'chat',
  user: null,
  authReady: false,
  prefillEmail: '',
  setViewMode: (viewMode) => set({ viewMode }),
  setThemeMode: (themeMode) => set({ themeMode }),
  setActiveDeskTab: (activeDeskTab) => set({ activeDeskTab }),
  setUser: (user) => set({ user }),
  setAuthReady: (authReady) => set({ authReady }),
  setPrefillEmail: (prefillEmail) => set({ prefillEmail }),
}));
