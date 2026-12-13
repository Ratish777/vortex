import { BasePage } from './BasePage.js';

export class ChatTabPage extends BasePage {
  get chatInput() {
    return this.byTestId('chat-input');
  }

  get sendButton() {
    return this.byTestId('chat-send-button');
  }

  get stopButton() {
    return this.byTestId('chat-stop-button');
  }

  get modePill() {
    return this.byTestId('chat-mode-pill');
  }

  modeOption(modeId) {
    return this.byTestId(`chat-mode-option-${modeId}`);
  }

  modeOptionByText(label) {
    return this.byText(label);
  }

  get streamingAssistant() {
    return this.byTestId('chat-assistant-streaming');
  }

  get firstCitationChip() {
    return this.byTestId('chat-citation-chip-1');
  }

  get anyCitationChip() {
    return this.byDescContains('[1]');
  }

  get citationReaderDialog() {
    return this.byTestId('citation-reader-dialog');
  }

  get citationReaderCloseBtn() {
    return this.byTestId('citation-reader-close-btn');
  }

  get assistantMessagesSelector() {
    return 'android=new UiSelector().resourceIdMatches("^chat-assistant-msg-.*")';
  }

  async waitForLoaded(timeout = 15000) {
    await this.waitForVisible(this.chatInput, timeout);
    await this.waitForVisible(this.modePill, timeout);
  }

  async getModeLabel() {
    return this.getAttr(this.modePill, 'content-desc');
  }

  async switchMode(modeId, label) {
    await this.tap(this.modePill);
    await this.waitForAnyVisible([this.modeOption(modeId), this.modeOptionByText(label)], 8000);
    if (await this.isVisible(this.modeOption(modeId), 1000)) {
      await this.tap(this.modeOption(modeId));
    } else {
      await this.tap(this.modeOptionByText(label));
    }
    await this.driver.waitUntil(
      async () => (await this.getModeLabel()).includes(label),
      { timeout: 8000, interval: 250, timeoutMsg: `Mode pill did not update to ${label}` },
    );
  }

  async countAssistantMessages() {
    const els = await this.driver.$$(this.assistantMessagesSelector);
    return els.length;
  }

  async askQuestion(question, timeoutMs = 90000) {
    const beforeCount = await this.countAssistantMessages();
    await this.type(this.chatInput, question);
    await this.safeHideKeyboard();
    await this.tap(this.sendButton);

    await this.driver.waitUntil(
      async () => {
        const streaming = await this.isVisible(this.streamingAssistant, 300);
        if (streaming) return false;
        const afterCount = await this.countAssistantMessages();
        return afterCount > beforeCount;
      },
      {
        timeout: timeoutMs,
        interval: 800,
        timeoutMsg: `Timed out waiting for streamed AI reply after ${timeoutMs}ms`,
      },
    );
  }

  async getLatestAssistantText() {
    const els = await this.driver.$$(this.assistantMessagesSelector);
    if (els.length === 0) return '';
    const last = els[els.length - 1];
    const textNodes = await last.$$('android.widget.TextView');
    const parts = [];
    for (const node of textNodes) {
      const t = await node.getText().catch(() => '');
      if (t) parts.push(t);
    }
    return parts.join(' ').trim();
  }

  async waitForCitationChip(timeout = 20000) {
    return this.waitForAnyVisible([this.firstCitationChip, this.anyCitationChip], timeout);
  }

  async tapCitationAndVerifyReader() {
    const chip = await this.waitForCitationChip(20000);
    await chip.click();
    await this.waitForVisible(this.citationReaderDialog, 15000);
  }

  async closeCitationReader() {
    await this.tap(this.citationReaderCloseBtn);
    await this.waitForGone(this.citationReaderDialog, 10000);
  }
}
