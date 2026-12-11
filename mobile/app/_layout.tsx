import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot, useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { verifyAuth } from '../lib/api';
import { onAuthChange } from '../lib/auth';
import { cache } from '../lib/cache';
import { THEME_CACHE_KEY, upsertRecentAccount } from '../lib/recentAccounts';
import { darkTheme, lightTheme } from '../lib/theme';
import { useAppStore, type ThemeMode } from '../stores/useAppStore';

const queryClient = new QueryClient();

function WebScrollbarStyle({ isDark }: { isDark: boolean }) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const id = 'vortex-scrollbar-theme';
    let el = document.getElementById(id) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      document.head.appendChild(el);
    }
    const thumb = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.22)';
    const thumbHover = isDark ? 'rgba(255,255,255,0.32)' : 'rgba(15,23,42,0.38)';
    el.textContent = `
      * { scrollbar-width: thin; scrollbar-color: ${thumb} transparent; }
      ::-webkit-scrollbar { width: 7px; height: 7px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${thumb}; border-radius: 999px; }
      ::-webkit-scrollbar-thumb:hover { background: ${thumbHover}; }
    `;
  }, [isDark]);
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
          const profile = await verifyAuth();
          if (profile.settings?.appearance) {
            setThemeMode(profile.settings.appearance);
            cache.set(THEME_CACHE_KEY, profile.settings.appearance).catch(() => {});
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
  const resolved = themeMode === 'system' ? systemScheme : themeMode;
  const isDark = resolved === 'dark';
  const theme = isDark ? darkTheme : lightTheme;

  return (
    <QueryClientProvider client={queryClient}>
      <PaperProvider theme={theme}>
        <WebScrollbarStyle isDark={isDark} />
        <AuthGate />
      </PaperProvider>
    </QueryClientProvider>
  );
}
