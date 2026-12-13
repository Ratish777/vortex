/**
 * BasePage with explicit waits ONLY (no fixed sleeps).
 * All Android locator strategies live inside Page Objects extending BasePage.
 */
export class BasePage {
  constructor(driver) {
    this.driver = driver;
  }

  /**
   * Locator strategy confirmed against React Native Android UiAutomator2 page source:
   * - `testID="..."` maps to `resource-id` in Android accessibility hierarchy.
   * - `accessibilityLabel="..."` maps to `content-desc` (`~...` in WebdriverIO).
   */
  byTestId(testId) {
    return `android=new UiSelector().resourceId("${testId}")`;
  }

  byAccessibilityId(label) {
    return `~${label}`;
  }

  byText(text) {
    return `android=new UiSelector().text("${text}")`;
  }

  byTextContains(partial) {
    return `android=new UiSelector().textContains("${partial}")`;
  }

  byDescContains(partial) {
    return `android=new UiSelector().descriptionContains("${partial}")`;
  }

  async waitForVisible(selector, timeout = 20000) {
    const el = await this.driver.$(selector);
    await el.waitForDisplayed({
      timeout,
      interval: 300,
      timeoutMsg: `Timed out waiting for element visible: ${selector}`,
    });
    return el;
  }

  async waitForAnyVisible(selectors, timeout = 20000) {
    let matchedEl = null;
    await this.driver.waitUntil(
      async () => {
        for (const sel of selectors) {
          const el = await this.driver.$(sel);
          if (await el.isDisplayed().catch(() => false)) {
            matchedEl = el;
            return true;
          }
        }
        return false;
      },
      {
        timeout,
        interval: 300,
        timeoutMsg: `Timed out waiting for any of [${selectors.join(', ')}]`,
      },
    );
    return matchedEl;
  }

  async waitForGone(selector, timeout = 20000) {
    await this.driver.waitUntil(
      async () => {
        const el = await this.driver.$(selector);
        return !(await el.isDisplayed().catch(() => false));
      },
      {
        timeout,
        interval: 300,
        timeoutMsg: `Timed out waiting for element to disappear: ${selector}`,
      },
    );
  }

  async isVisible(selector, timeout = 2000) {
    try {
      const el = await this.driver.$(selector);
      await el.waitForDisplayed({ timeout, interval: 250 });
      return true;
    } catch {
      return false;
    }
  }

  async tap(selector, timeout = 20000) {
    const el = await this.waitForVisible(selector, timeout);
    await el.click();
    return el;
  }

  async type(selector, text, timeout = 20000) {
    let lastErr;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const el = await this.waitForVisible(selector, timeout);
        await el.click();
        // Re-query after focus/click in case keyboard resize or React re-render replaced the native view.
        const fresh = await this.waitForVisible(selector, timeout);
        await fresh.setValue(text);
        return fresh;
      } catch (err) {
        lastErr = err;
        if (!String(err?.message || '').toLowerCase().includes('stale')) {
          throw err;
        }
      }
    }
    throw lastErr;
  }

  async waitForEnabled(selector, timeout = 10000) {
    const el = await this.waitForVisible(selector, timeout);
    await this.driver.waitUntil(
      async () => el.isEnabled().catch(() => false),
      {
        timeout,
        interval: 250,
        timeoutMsg: `Timed out waiting for element to become enabled: ${selector}`,
      },
    );
    return el;
  }

  async getText(selector, timeout = 20000) {
    const el = await this.waitForVisible(selector, timeout);
    return (await el.getText()) || '';
  }

  async getAttr(selector, attr, timeout = 20000) {
    const el = await this.waitForVisible(selector, timeout);
    return (await el.getAttribute(attr)) || '';
  }

  async safeHideKeyboard() {
    try {
      const shown = await this.driver.isKeyboardShown();
      if (shown) {
        await this.driver.hideKeyboard();
      }
    } catch {
      // Ignore if keyboard is already hidden or unsupported.
    }
  }

  async scrollToText(text) {
    const sel = `android=new UiScrollable(new UiSelector().scrollable(true)).scrollIntoView(new UiSelector().textContains("${text}"))`;
    const el = await this.driver.$(sel);
    await el.waitForDisplayed({ timeout: 15000, interval: 300 });
    return el;
  }

  async scrollToTestId(testId) {
    const direct = await this.driver.$(this.byTestId(testId));
    if (await direct.isDisplayed().catch(() => false)) {
      return direct;
    }
    for (const instance of [0, 1]) {
      try {
        const sel = `android=new UiScrollable(new UiSelector().scrollable(true).instance(${instance})).scrollIntoView(new UiSelector().resourceId("${testId}"))`;
        const el = await this.driver.$(sel);
        if (await el.isDisplayed().catch(() => false)) {
          return el;
        }
      } catch {
        // Try next scrollable container instance.
      }
    }
    return this.waitForVisible(this.byTestId(testId), 10000);
  }
}
