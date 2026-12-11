import { create } from 'zustand';
import type { ChatMode, UserSettings } from '../lib/api';
import type {
  AccentPresetId,
  ChatWidthKey,
  DensityKey,
  FontSizeKey,
} from '../theme/tokens';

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
  accentPreset: AccentPresetId;
  fontSize: FontSizeKey;
  density: DensityKey;
  chatWidth: ChatWidthKey;
  reduceMotion: boolean;
  defaultChatMode: ChatMode;
  activeDeskTab: DeskTab;
  user: SessionUser | null;
  authReady: boolean;
  prefillEmail: string;
  setViewMode: (mode: ViewMode) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setAccentPreset: (preset: AccentPresetId) => void;
  setFontSize: (size: FontSizeKey) => void;
  setDensity: (density: DensityKey) => void;
  setChatWidth: (width: ChatWidthKey) => void;
  setReduceMotion: (reduce: boolean) => void;
  setDefaultChatMode: (mode: ChatMode) => void;
  applyUserSettings: (s: Partial<UserSettings>) => void;
  setActiveDeskTab: (tab: DeskTab) => void;
  setUser: (user: SessionUser | null) => void;
  setAuthReady: (ready: boolean) => void;
  setPrefillEmail: (email: string) => void;
}

export const useAppStore = create<AppState>((set) => ({
  viewMode: 'tile',
  themeMode: 'system',
  accentPreset: 'indigo',
  fontSize: 'medium',
  density: 'comfortable',
  chatWidth: 'standard',
  reduceMotion: false,
  defaultChatMode: 'normal',
  activeDeskTab: 'chat',
  user: null,
  authReady: false,
  prefillEmail: '',
  setViewMode: (viewMode) => set({ viewMode }),
  setThemeMode: (themeMode) => set({ themeMode }),
  setAccentPreset: (accentPreset) => set({ accentPreset }),
  setFontSize: (fontSize) => set({ fontSize }),
  setDensity: (density) => set({ density }),
  setChatWidth: (chatWidth) => set({ chatWidth }),
  setReduceMotion: (reduceMotion) => set({ reduceMotion }),
  setDefaultChatMode: (defaultChatMode) => set({ defaultChatMode }),
  applyUserSettings: (s) =>
    set((state) => ({
      themeMode:
        s.appearance === 'light' || s.appearance === 'dark' || s.appearance === 'system'
          ? s.appearance
          : state.themeMode,
      accentPreset: s.accent_preset ?? state.accentPreset,
      fontSize: s.font_size ?? state.fontSize,
      density: s.density ?? state.density,
      viewMode: s.default_view ?? state.viewMode,
      chatWidth: s.chat_width ?? state.chatWidth,
      reduceMotion: typeof s.reduce_motion === 'boolean' ? s.reduce_motion : state.reduceMotion,
      defaultChatMode: s.default_chat_mode ?? state.defaultChatMode,
    })),
  setActiveDeskTab: (activeDeskTab) => set({ activeDeskTab }),
  setUser: (user) => set({ user }),
  setAuthReady: (authReady) => set({ authReady }),
  setPrefillEmail: (prefillEmail) => set({ prefillEmail }),
}));
