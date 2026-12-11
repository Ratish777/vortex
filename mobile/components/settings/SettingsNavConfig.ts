import type { MaterialCommunityIcons } from '@expo/vector-icons';

export type SettingsSectionId =
  | 'profile'
  | 'accounts'
  | 'security'
  | 'details'
  | 'appearance'
  | 'notifications'
  | 'voice'
  | 'study'
  | 'tools'
  | 'storage'
  | 'archived'
  | 'history'
  | 'help';

export interface SettingsNavItem {
  id: SettingsSectionId;
  label: string;
  subtitle: string;
  group: 'Account' | 'App Preferences' | 'Data & System';
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  route: string;
}

export const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  {
    id: 'profile',
    label: 'My profile',
    subtitle: 'Avatar, name, college, course & year',
    group: 'Account',
    icon: 'account-circle-outline',
    route: '/(main)/settings/profile',
  },
  {
    id: 'accounts',
    label: 'Accounts',
    subtitle: 'Switch or remove accounts on this device',
    group: 'Account',
    icon: 'account-switch-outline',
    route: '/(main)/settings/accounts',
  },
  {
    id: 'security',
    label: 'Security & login',
    subtitle: 'Password, Google link, sessions & deletion',
    group: 'Account',
    icon: 'shield-check-outline',
    route: '/(main)/settings/account/security',
  },
  {
    id: 'details',
    label: 'Account details',
    subtitle: 'Profile summary, language & created date',
    group: 'Account',
    icon: 'card-account-details-outline',
    route: '/(main)/settings/account/details',
  },
  {
    id: 'appearance',
    label: 'Appearance',
    subtitle: 'Theme, accents, typography, density & motion',
    group: 'App Preferences',
    icon: 'palette-outline',
    route: '/(main)/settings/app/appearance',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    subtitle: 'Reminders, quiet hours & alerts',
    group: 'App Preferences',
    icon: 'bell-outline',
    route: '/(main)/settings/app/notifications',
  },
  {
    id: 'voice',
    label: 'Voice',
    subtitle: 'Voice preview, speed, mic language & STT',
    group: 'App Preferences',
    icon: 'microphone-outline',
    route: '/(main)/settings/app/voice',
  },
  {
    id: 'study',
    label: 'Study preferences',
    subtitle: 'Default mode, style, exam length & instructions',
    group: 'App Preferences',
    icon: 'school-outline',
    route: '/(main)/settings/app/study',
  },
  {
    id: 'tools',
    label: 'Tools & models',
    subtitle: 'AI providers, health checks, failover & local-only',
    group: 'Data & System',
    icon: 'tune-variant',
    route: '/(main)/settings/app/tools',
  },
  {
    id: 'storage',
    label: 'Storage',
    subtitle: 'Per-Desk usage & offline cache cleanup',
    group: 'Data & System',
    icon: 'database-outline',
    route: '/(main)/settings/app/storage',
  },
  {
    id: 'archived',
    label: 'Archived chats',
    subtitle: 'Search, restore or delete archived replies',
    group: 'Data & System',
    icon: 'archive-outline',
    route: '/(main)/settings/app/archived',
  },
  {
    id: 'history',
    label: 'History & data',
    subtitle: 'Search history, JSON export & privacy notice',
    group: 'Data & System',
    icon: 'history',
    route: '/(main)/settings/app/history',
  },
  {
    id: 'help',
    label: 'Help & about',
    subtitle: 'Version, shortcuts, feedback & tour',
    group: 'Data & System',
    icon: 'help-circle-outline',
    route: '/(main)/settings/help',
  },
];
