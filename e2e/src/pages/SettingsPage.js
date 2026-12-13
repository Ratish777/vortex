import { BasePage } from './BasePage.js';

export const ALL_SETTINGS_SECTIONS = [
  { id: 'profile', label: 'My profile', expectedTitle: 'My profile' },
  { id: 'accounts', label: 'Accounts', expectedTitle: 'Accounts' },
  { id: 'security', label: 'Security & login', expectedTitle: 'Security & login' },
  { id: 'details', label: 'Account details', expectedTitle: 'Account details' },
  { id: 'appearance', label: 'Appearance', expectedTitle: 'Appearance' },
  { id: 'notifications', label: 'Notifications', expectedTitle: 'Notifications' },
  { id: 'voice', label: 'Voice', expectedTitle: 'Voice' },
  { id: 'study', label: 'Study preferences', expectedTitle: 'Study preferences' },
  { id: 'tools', label: 'Tools & models', expectedTitle: 'Tools & models' },
  { id: 'storage', label: 'Storage', expectedTitle: 'Storage' },
  { id: 'archived', label: 'Archived chats', expectedTitle: 'Archived chats' },
  { id: 'history', label: 'History & data', expectedTitle: 'History & data' },
  { id: 'help', label: 'Help & about', expectedTitle: 'Help & about' },
];

export class SettingsPage extends BasePage {
  get backButton() {
    return this.byTestId('settings-back-button');
  }

  get closeButton() {
    return this.byTestId('settings-close-button');
  }

  get signOutButton() {
    return this.byTestId('settings-sign-out-button');
  }

  get popupSignOutButton() {
    return this.byTestId('settings-popup-sign-out-button');
  }

  get signOutConfirmButton() {
    return this.byTestId('settings-signout-dialog-confirm');
  }

  sectionRow(sectionId) {
    return this.byTestId(`settings-row-${sectionId}`);
  }

  get themeDark() {
    return this.byTestId('settings-theme-control-dark');
  }

  get themeLight() {
    return this.byTestId('settings-theme-control-light');
  }

  get fontSizeSelect() {
    return this.byTestId('settings-font-size-select');
  }

  fontSizeOption(val) {
    return this.byTestId(`settings-font-size-select-opt-${val}`);
  }

  get defaultViewList() {
    return this.byTestId('settings-default-view-control-list');
  }

  get defaultViewTile() {
    return this.byTestId('settings-default-view-control-tile');
  }

  get defaultChatModeSelect() {
    return this.byTestId('settings-default-chat-mode-select');
  }

  defaultChatModeOption(val) {
    return this.byTestId(`settings-default-chat-mode-select-opt-${val}`);
  }

  async waitForIndexLoaded(timeout = 15000) {
    await this.waitForAnyVisible(
      [this.sectionRow('profile'), this.sectionRow('appearance'), this.sectionRow('help')],
      timeout,
    );
  }

  async openSection(sectionId, expectedTitle) {
    await this.scrollToTestId(`settings-row-${sectionId}`).catch(() => {});
    await this.tap(this.sectionRow(sectionId));
    await this.waitForVisible(this.byText(expectedTitle), 15000);
  }

  async goBack() {
    if (await this.isVisible(this.backButton, 1200)) {
      await this.tap(this.backButton);
    }
  }

  async closeToDashboard() {
    await this.tap(this.closeButton);
  }

  async selectTheme(mode) {
    const target = mode === 'dark' ? this.themeDark : this.themeLight;
    await this.tap(target);
  }

  async isThemeSelected(mode) {
    const target = mode === 'dark' ? this.themeDark : this.themeLight;
    const el = await this.waitForVisible(target);
    return String(await el.getAttribute('selected')) === 'true';
  }

  async selectFontSize(val) {
    await this.tap(this.fontSizeSelect);
    await this.tap(this.fontSizeOption(val));
  }

  async getFontSizeLabel() {
    return this.getAttr(this.fontSizeSelect, 'content-desc');
  }

  async selectDefaultView(mode) {
    await this.scrollToTestId('settings-default-view-control-list').catch(() => {});
    const target = mode === 'list' ? this.defaultViewList : this.defaultViewTile;
    await this.tap(target);
  }

  async isDefaultViewSelected(mode) {
    await this.scrollToTestId('settings-default-view-control-list').catch(() => {});
    const target = mode === 'list' ? this.defaultViewList : this.defaultViewTile;
    const el = await this.waitForVisible(target);
    return String(await el.getAttribute('selected')) === 'true';
  }

  async selectDefaultChatMode(mode) {
    await this.scrollToTestId('settings-default-chat-mode-select').catch(() => {});
    await this.tap(this.defaultChatModeSelect);
    await this.tap(this.defaultChatModeOption(mode));
  }

  async getDefaultChatModeLabel() {
    await this.scrollToTestId('settings-default-chat-mode-select').catch(() => {});
    return this.getAttr(this.defaultChatModeSelect, 'content-desc');
  }

  async signOut() {
    if (await this.isVisible(this.popupSignOutButton, 1200)) {
      await this.tap(this.popupSignOutButton);
    } else {
      await this.scrollToTestId('settings-sign-out-button').catch(() => {});
      await this.tap(this.signOutButton);
    }
    await this.tap(this.signOutConfirmButton);
  }
}
