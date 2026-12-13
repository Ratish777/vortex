import { BasePage } from './BasePage.js';

export class DashboardPage extends BasePage {
  get privacyAcceptBtn() {
    return this.byTestId('privacy-accept-btn');
  }

  get searchToggleBtn() {
    return this.byTestId('dashboard-search-toggle');
  }

  get searchInput() {
    return this.byTestId('dashboard-search-input');
  }

  get searchClearBtn() {
    return this.byTestId('dashboard-search-clear');
  }

  get viewToggleTile() {
    return this.byTestId('dashboard-view-toggle-tile');
  }

  get viewToggleList() {
    return this.byTestId('dashboard-view-toggle-list');
  }

  get profileMenuBtn() {
    return this.byTestId('dashboard-profile-menu');
  }

  get sidebarAccountMenuBtn() {
    return this.byTestId('sidebar-account-menu');
  }

  get newDeskFab() {
    return this.byTestId('dashboard-new-desk-fab');
  }

  get sidebarNewDeskBtn() {
    return this.byTestId('sidebar-new-desk-btn');
  }

  get sidebarAllDesks() {
    return this.byTestId('sidebar-all-desks');
  }

  get sidebarArchivedDesks() {
    return this.byTestId('sidebar-archived-desks');
  }

  get emptyState() {
    return this.byTestId('dashboard-empty-state');
  }

  get emptyCreateBtn() {
    return this.byTestId('dashboard-empty-create-btn');
  }

  get deskModalTitleInput() {
    return this.byTestId('desk-modal-title-input');
  }

  get deskModalDescInput() {
    return this.byTestId('desk-modal-desc-input');
  }

  get deskModalSaveBtn() {
    return this.byTestId('desk-modal-save-btn');
  }

  get deleteConfirmInput() {
    return this.byTestId('delete-desk-dialog-input');
  }

  get deleteConfirmBtn() {
    return this.byTestId('delete-desk-dialog-confirm');
  }

  get signOutConfirmBtn() {
    return this.byTestId('signout-dialog-confirm');
  }

  get menuSettings() {
    return this.byText('Settings');
  }

  get menuArchivedDesks() {
    return this.byText('Archived Desks');
  }

  get menuAllDesks() {
    return this.byText('All Desks');
  }

  get menuSignOut() {
    return this.byText('Sign out');
  }

  deskItemByTitle(title) {
    return this.byAccessibilityId(`Open Desk ${title}`);
  }

  deskMenuByTitle(title) {
    return this.byAccessibilityId(`Options for ${title}`);
  }

  deskCardById(deskId) {
    return this.byTestId(`desk-card-${deskId}`);
  }

  deskRowById(deskId) {
    return this.byTestId(`desk-row-${deskId}`);
  }

  get deskMenuRename() {
    return this.byText('Rename & edit');
  }

  get deskMenuArchive() {
    return this.byText('Archive Desk');
  }

  get deskMenuDelete() {
    return this.byText('Delete Desk');
  }

  async dismissPrivacyIfPresent() {
    if (await this.isVisible(this.privacyAcceptBtn, 2500)) {
      await this.tap(this.privacyAcceptBtn);
      await this.waitForGone(this.privacyAcceptBtn, 10000);
    }
  }

  async waitForLoaded(timeout = 30000) {
    await this.waitForAnyVisible([this.viewToggleTile, this.newDeskFab, this.privacyAcceptBtn], timeout);
    await this.dismissPrivacyIfPresent();
    await this.waitForVisible(this.viewToggleTile, timeout);
  }

  async isOnDashboard(timeout = 3000) {
    return this.isVisible(this.viewToggleTile, timeout);
  }

  async createDesk(title, description = '') {
    const btn = await this.waitForAnyVisible([this.newDeskFab, this.sidebarNewDeskBtn], 15000);
    await btn.click();
    await this.type(this.deskModalTitleInput, title);
    if (description) {
      await this.type(this.deskModalDescInput, description);
    }
    await this.safeHideKeyboard();
    await this.tap(this.deskModalSaveBtn);
    await this.waitForGone(this.deskModalSaveBtn, 15000);
    await this.waitForVisible(this.deskItemByTitle(title), 15000);
  }

  async searchDesks(text) {
    if (!(await this.isVisible(this.searchInput, 1000))) {
      await this.tap(this.searchToggleBtn);
    }
    await this.type(this.searchInput, text);
    await this.safeHideKeyboard();
  }

  async clearSearch() {
    if (await this.isVisible(this.searchClearBtn, 1500)) {
      await this.tap(this.searchClearBtn);
    } else if (await this.isVisible(this.searchInput, 1500)) {
      await this.type(this.searchInput, '');
    }
  }

  async toggleToListView() {
    await this.tap(this.viewToggleList);
  }

  async toggleToTileView() {
    await this.tap(this.viewToggleTile);
  }

  async isDeskRenderedInListView(deskId, timeout = 8000) {
    return this.isVisible(this.deskRowById(deskId), timeout);
  }

  async isDeskRenderedInTileView(deskId, timeout = 8000) {
    return this.isVisible(this.deskCardById(deskId), timeout);
  }

  async isToggleSelected(mode) {
    const sel = mode === 'list' ? this.viewToggleList : this.viewToggleTile;
    const el = await this.waitForVisible(sel);
    const selectedAttr = await el.getAttribute('selected').catch(() => 'false');
    return String(selectedAttr) === 'true';
  }

  async openDesk(title) {
    await this.tap(this.deskItemByTitle(title), 20000);
  }

  async renameDesk(oldTitle, newTitle) {
    await this.tap(this.deskMenuByTitle(oldTitle));
    await this.tap(this.deskMenuRename);
    await this.type(this.deskModalTitleInput, newTitle);
    await this.safeHideKeyboard();
    await this.tap(this.deskModalSaveBtn);
    await this.waitForGone(this.deskModalSaveBtn, 15000);
    await this.waitForVisible(this.deskItemByTitle(newTitle), 15000);
  }

  async archiveDesk(title) {
    await this.tap(this.deskMenuByTitle(title));
    await this.tap(this.deskMenuArchive);
    await this.waitForGone(this.deskItemByTitle(title), 15000);
  }

  async toggleArchivedDesksView() {
    if (await this.isVisible(this.sidebarArchivedDesks, 1500)) {
      await this.tap(this.sidebarArchivedDesks);
      return;
    }
    const menuBtn = await this.waitForAnyVisible([this.profileMenuBtn, this.sidebarAccountMenuBtn], 10000);
    await menuBtn.click();
    await this.waitForAnyVisible([this.menuArchivedDesks, this.menuAllDesks], 8000);
    if (await this.isVisible(this.menuArchivedDesks, 1000)) {
      await this.tap(this.menuArchivedDesks);
    } else {
      await this.tap(this.menuAllDesks);
    }
  }

  async deleteDeskWithConfirmation(title) {
    await this.tap(this.deskMenuByTitle(title));
    await this.tap(this.deskMenuDelete);
    await this.type(this.deleteConfirmInput, 'DELETE');
    await this.safeHideKeyboard();
    await this.tap(this.deleteConfirmBtn);
    await this.waitForGone(this.deleteConfirmBtn, 15000);
    await this.waitForGone(this.deskItemByTitle(title), 15000);
  }

  async openSettings() {
    const menuBtn = await this.waitForAnyVisible([this.profileMenuBtn, this.sidebarAccountMenuBtn], 10000);
    await menuBtn.click();
    await this.tap(this.menuSettings);
  }

  async signOut() {
    const menuBtn = await this.waitForAnyVisible([this.profileMenuBtn, this.sidebarAccountMenuBtn], 10000);
    await menuBtn.click();
    await this.tap(this.menuSignOut);
    await this.tap(this.signOutConfirmBtn);
  }

  async waitForEmptyState(timeout = 15000) {
    await this.waitForVisible(this.emptyState, timeout);
  }
}
