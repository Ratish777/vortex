import { BasePage } from './BasePage.js';

export class SourcesTabPage extends BasePage {
  get addButton() {
    return this.byTestId('sources-add-button');
  }

  get studySourcesHeading() {
    return this.byText('Study Sources');
  }

  get uploadFileMenuItem() {
    return this.byTextContains('Upload File (PDF');
  }

  get emptyUploadButton() {
    return this.byTestId('sources-empty-upload-button');
  }

  sourceRow(sourceId) {
    return this.byTestId(`source-row-${sourceId}`);
  }

  sourceRowByName(name) {
    return this.byTextContains(name);
  }

  sourceStatusChip(sourceId) {
    return this.byTestId(`source-status-chip-${sourceId}`);
  }

  sourceSearchableStageChip(sourceId) {
    return this.byTestId(`source-stage-${sourceId}-searchable`);
  }

  get enrichedChipText() {
    return this.byText('Enriched');
  }

  get searchableChipText() {
    return this.byText('searchable');
  }

  // Android system DocumentsUI picker locators
  get pickerShowRootsBtn() {
    return '~Show roots';
  }

  get pickerDownloadsRoot() {
    return this.byText('Downloads');
  }

  pickerFileByName(filename) {
    return this.byTextContains(filename);
  }

  async waitForLoaded(timeout = 15000) {
    await this.waitForVisible(this.studySourcesHeading, timeout);
    await this.waitForVisible(this.addButton, timeout);
  }

  async waitForSourceVisible(sourceName, timeout = 20000) {
    await this.waitForVisible(this.sourceRowByName(sourceName), timeout);
  }

  async waitForSourceSearchable(sourceId, timeout = 120000) {
    if (sourceId) {
      await this.waitForVisible(this.sourceStatusChip(sourceId), timeout);
      await this.waitForAnyVisible(
        [this.sourceSearchableStageChip(sourceId), this.enrichedChipText],
        timeout,
      );
    } else {
      await this.waitForAnyVisible([this.searchableChipText, this.enrichedChipText], timeout);
    }
  }

  async getStatusChipText(sourceId) {
    return this.getText(this.sourceStatusChip(sourceId));
  }

  /**
   * Open the Android file picker from Sources and select a file pushed to /sdcard/Download.
   */
  async uploadFileViaAndroidPicker(filename) {
    if (await this.isVisible(this.emptyUploadButton, 2000)) {
      await this.tap(this.emptyUploadButton);
    } else {
      await this.tap(this.addButton);
      await this.tap(this.uploadFileMenuItem);
    }

    // Wait for Android system file picker (DocumentsUI / MyFiles)
    await this.driver.waitUntil(
      async () => (await this.driver.getCurrentPackage().catch(() => '')) !== 'com.vortex.app',
      { timeout: 15000, interval: 400, timeoutMsg: 'Android system file picker did not open' },
    );

    const targetFile = this.pickerFileByName(filename);
    const appearedDirectly = await this.isVisible(targetFile, 5000);
    if (!appearedDirectly) {
      if (await this.isVisible(this.pickerShowRootsBtn, 3000)) {
        await this.tap(this.pickerShowRootsBtn);
        if (await this.isVisible(this.pickerDownloadsRoot, 4000)) {
          await this.tap(this.pickerDownloadsRoot);
        }
      } else if (await this.isVisible(this.pickerDownloadsRoot, 3000)) {
        await this.tap(this.pickerDownloadsRoot);
      }
    }
    if (!(await this.isVisible(targetFile, 4000))) {
      await this.scrollToText(filename).catch(() => {});
    }
    await this.tap(targetFile, 15000);
    await this.waitForSourceVisible(filename, 30000);
  }
}
