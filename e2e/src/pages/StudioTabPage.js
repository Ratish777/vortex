import { BasePage } from './BasePage.js';

export const STUDIO_TOOLS = [
  { id: 'flashcards', label: 'Flash Cards' },
  { id: 'mindmap', label: 'Mind Map' },
  { id: 'infographic', label: 'Infographic' },
  { id: 'formulas', label: 'Formula Sheet' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'audio', label: 'Audio Overview' },
  { id: 'report', label: 'Report' },
];

export class StudioTabPage extends BasePage {
  toolTile(toolId) {
    return this.byTestId(`studio-tool-tile-${toolId}`);
  }

  get viewerBackBtn() {
    return this.byTestId('studio-viewer-back-btn');
  }

  savedItemByTool(toolId) {
    return `android=new UiSelector().resourceIdMatches("^studio-saved-item-${toolId}-.*")`;
  }

  get readyChip() {
    return this.byText('Ready');
  }

  async waitForLoaded(timeout = 15000) {
    await this.waitForVisible(this.toolTile('flashcards'), timeout);
  }

  async verifyAll7ToolTilesPresent() {
    for (const tool of STUDIO_TOOLS) {
      await this.scrollToTestId(`studio-tool-tile-${tool.id}`).catch(() => {});
      await this.waitForVisible(this.toolTile(tool.id), 10000);
    }
  }

  async generateToolAndWait(toolId, label, timeoutMs = 120000) {
    await this.scrollToTestId(`studio-tool-tile-${toolId}`).catch(() => {});
    await this.tap(this.toolTile(toolId));

    // Wait for saved item card to appear and become clickable (status === 'ready', i.e. not "Generating...")
    const cardSelector = this.savedItemByTool(toolId);
    await this.driver.waitUntil(
      async () => {
        try {
          const direct = await this.driver.$(cardSelector);
          if (!(await direct.isDisplayed().catch(() => false))) {
            for (const inst of [0, 1]) {
              const scrollSel = `android=new UiScrollable(new UiSelector().scrollable(true).instance(${inst})).scrollIntoView(new UiSelector().resourceIdMatches("^studio-saved-item-${toolId}-.*"))`;
              const scrolled = await this.driver.$(scrollSel);
              if (await scrolled.isDisplayed().catch(() => false)) break;
            }
          }
        } catch {
          // Ignore scroll lookup errors while item is still being created.
        }
        const card = await this.driver.$(cardSelector);
        if (!(await card.isDisplayed().catch(() => false))) return false;
        const textViews = await card.$$('android.widget.TextView');
        let text = '';
        for (const tv of textViews) {
          text += ' ' + (await tv.getText().catch(() => ''));
        }
        return text.includes(label) && !text.includes('Generating...');
      },
      {
        timeout: timeoutMs,
        interval: 1500,
        timeoutMsg: `Timed out waiting for Studio ${label} item to finish generating`,
      },
    );
  }

  async openSavedItem(toolId) {
    const card = await this.waitForVisible(this.savedItemByTool(toolId), 15000);
    await card.click();
    await this.waitForVisible(this.viewerBackBtn, 15000);
  }

  async closeSavedItemViewer() {
    await this.tap(this.viewerBackBtn);
    await this.waitForLoaded();
  }
}
