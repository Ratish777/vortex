import { SettingsNavItem, SETTINGS_NAV_ITEMS, type SettingsSectionId } from './SettingsNavConfig';
import { renderSettingsSectionContent } from './SettingsPopup';
import { SettingsShell } from './SettingsShell';

export function SettingsRouteScreen({ sectionId }: { sectionId: SettingsSectionId }) {
  const nav: SettingsNavItem =
    SETTINGS_NAV_ITEMS.find((i) => i.id === sectionId) ?? SETTINGS_NAV_ITEMS[0];

  return (
    <SettingsShell title={nav.label} subtitle={nav.subtitle} icon={nav.icon}>
      {renderSettingsSectionContent(sectionId)}
    </SettingsShell>
  );
}
