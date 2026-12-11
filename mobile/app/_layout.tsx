import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot, useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform, View, useColorScheme } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { ToastProvider } from '../components/ui/Toast';
import { verifyAuth } from '../lib/api';
import { onAuthChange } from '../lib/auth';
import { cache } from '../lib/cache';
import { THEME_CACHE_KEY, upsertRecentAccount } from '../lib/recentAccounts';
import { buildPaperTheme, getColorTokens, type AccentPresetId } from '../theme/tokens';
import { useAppStore, type ThemeMode } from '../stores/useAppStore';

const queryClient = new QueryClient();

function WebScrollbarStyle({
  isDark,
  accentPreset,
}: {
  isDark: boolean;
  accentPreset: AccentPresetId;
}) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const id = 'vortex-scrollbar-theme';
    let el = document.getElementById(id) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      document.head.appendChild(el);
    }
    const t = getColorTokens(isDark, accentPreset);
    el.textContent = `
      * { scrollbar-width: thin; scrollbar-color: ${t.border} transparent; }
      ::-webkit-scrollbar { width: 7px; height: 7px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${t.border}; border-radius: 999px; }
      ::-webkit-scrollbar-thumb:hover { background: ${t.textMuted}; }
      *:focus-visible { outline: 2px solid ${t.primary}; outline-offset: 2px; }
    `;
  }, [accentPreset, isDark]);
  return null;
}

function AuthGate() {
  const router = useRouter();
  const segments = useSegments();
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const setUser = useAppStore((s) => s.setUser);
  const setAuthReady = useAppStore((s) => s.setAuthReady);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const prevUidRef = useRef<string | null>(null);

  useEffect(() => {
    cache.get<ThemeMode>(THEME_CACHE_KEY).then((saved) => {
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setThemeMode(saved);
      }
    });
  }, [setThemeMode]);

  useEffect(() => {
    const unsub = onAuthChange(async (fbUser) => {
      const prevUid = prevUidRef.current;
      const nextUid = fbUser?.uid ?? null;

      if (prevUid && prevUid !== nextUid) {
        queryClient.clear();
        await cache.deleteByPrefix(`${prevUid}:`);
      }
      prevUidRef.current = nextUid;

      if (fbUser) {
        const sessionUser = {
          uid: fbUser.uid,
          email: fbUser.email ?? '',
          name: fbUser.displayName ?? '',
          emailVerified: fbUser.emailVerified,
        };
        setUser(sessionUser);
        upsertRecentAccount(sessionUser).catch(() => {});
        try {
          const cachedSettings = await cache.get<Record<string, unknown>>(
            `${fbUser.uid}:settings_cache`,
          );
          if (cachedSettings) {
            useAppStore.getState().applyUserSettings(cachedSettings);
          }
          const profile = await verifyAuth();
          if (profile.settings) {
            useAppStore.getState().applyUserSettings(profile.settings);
            cache.set(`${fbUser.uid}:settings_cache`, profile.settings).catch(() => {});
            if (profile.settings.appearance) {
              cache.set(THEME_CACHE_KEY, profile.settings.appearance).catch(() => {});
            }
          }
        } catch {
          // Backend may be offline; session still persists in Firebase.
        }
      } else {
        setUser(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [setAuthReady, setThemeMode, setUser]);

  useEffect(() => {
    if (!authReady) return;
    const inAuthGroup = segments[0] === '(auth)';
    const atRoot = (segments as string[]).length === 0;
    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (user && (inAuthGroup || atRoot)) {
      router.replace('/(main)');
    }
  }, [authReady, router, segments, user]);

  return <Slot />;
}

export default function RootLayout() {
  const systemScheme = useColorScheme();
  const themeMode = useAppStore((s) => s.themeMode);
  const accentPreset = useAppStore((s) => s.accentPreset);
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const resolved = themeMode === 'system' ? systemScheme : themeMode;
  const isDark = resolved === 'dark';
  const fontsReady = fontsLoaded || Boolean(fontError);
  const theme = buildPaperTheme(isDark, accentPreset, fontsLoaded);

  return (
    <QueryClientProvider client={queryClient}>
      <PaperProvider theme={theme}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ToastProvider>
          <WebScrollbarStyle isDark={isDark} accentPreset={accentPreset} />
          {fontsReady ? (
            <AuthGate />
          ) : (
            <View style={{ flex: 1, backgroundColor: theme.colors.background }} />
          )}
        </ToastProvider>
      </PaperProvider>
    </QueryClientProvider>
  );
}
