import { BasePage } from './BasePage.js';

export class DeskPage extends BasePage {
  get backButton() {
    return this.byTestId('desk-back-button');
  }

  get headerTitle() {
    return this.byTestId('desk-header-title');
  }

  get settingsButton() {
    return this.byTestId('desk-settings-button');
  }

  // Phone bottom tabs (< 600dp)
  get sourcesTab() {
    return this.byTestId('desk-tab-sources');
  }

  get chatTab() {
    return this.byTestId('desk-tab-chat');
  }

  get studioTab() {
    return this.byTestId('desk-tab-studio');
  }

  // Tablet 2-pane drawer switcher (600dp..1023dp)
  get drawerSourcesBtn() {
    return this.byTestId('desk-drawer-switcher-sources');
  }

  get drawerStudioBtn() {
    return this.byTestId('desk-drawer-switcher-studio');
  }

  get drawerOpenSourcesBtn() {
    return this.byTestId('desk-drawer-open-sources');
  }

  get drawerOpenStudioBtn() {
    return this.byTestId('desk-drawer-open-studio');
  }

  get chatInput() {
    return this.byTestId('chat-input');
  }

  get studySourcesHeading() {
    return this.byText('Study Sources');
  }

  get studioFlashCardsTile() {
    return this.byTestId('studio-tool-tile-flashcards');
  }

  async waitForLoaded(timeout = 20000) {
    await this.waitForVisible(this.headerTitle, timeout);
    await this.waitForAnyVisible([this.chatTab, this.chatInput, this.drawerSourcesBtn], timeout);
  }

  async getTitle() {
    return this.getText(this.headerTitle);
  }

  async switchToSources() {
    if (await this.isVisible(this.sourcesTab, 1200)) {
      await this.tap(this.sourcesTab);
      return;
    }
    if (await this.isVisible(this.drawerSourcesBtn, 1200)) {
      await this.tap(this.drawerSourcesBtn);
      return;
    }
    if (await this.isVisible(this.drawerOpenSourcesBtn, 1200)) {
      await this.tap(this.drawerOpenSourcesBtn);
      return;
    }
    await this.waitForVisible(this.studySourcesHeading, 10000);
  }

  async switchToChat() {
    if (await this.isVisible(this.chatTab, 1200)) {
      await this.tap(this.chatTab);
      return;
    }
    // On tablet/desktop, Chat is always visible in the center/left pane.
    await this.waitForVisible(this.chatInput, 10000);
  }

  async switchToStudio() {
    if (await this.isVisible(this.studioTab, 1200)) {
      await this.tap(this.studioTab);
      return;
    }
    if (await this.isVisible(this.drawerStudioBtn, 1200)) {
      await this.tap(this.drawerStudioBtn);
      return;
    }
    if (await this.isVisible(this.drawerOpenStudioBtn, 1200)) {
      await this.tap(this.drawerOpenStudioBtn);
      return;
    }
    await this.waitForVisible(this.studioFlashCardsTile, 10000);
  }

  async goBack() {
    await this.tap(this.backButton);
  }
}
