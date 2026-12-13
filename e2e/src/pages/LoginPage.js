import { BasePage } from './BasePage.js';

export class LoginPage extends BasePage {
  get emailInput() {
    return this.byTestId('login-email-input');
  }

  get passwordInput() {
    return this.byTestId('login-password-input');
  }

  get signInButton() {
    return this.byTestId('login-submit-button');
  }

  get errorText() {
    return this.byTestId('login-error-text');
  }

  get titleText() {
    return this.byText('Sign in to Vortex');
  }

  async waitForLoaded(timeout = 25000) {
    await this.waitForVisible(this.emailInput, timeout);
  }

  async isOnLoginScreen(timeout = 3000) {
    return this.isVisible(this.emailInput, timeout);
  }

  async enterEmail(email) {
    await this.type(this.emailInput, email);
  }

  async enterPassword(password) {
    await this.type(this.passwordInput, password);
  }

  async tapSignIn() {
    await this.tap(this.signInButton);
  }

  async isSignInEnabled() {
    const el = await this.waitForVisible(this.signInButton);
    return el.isEnabled();
  }

  async login(email, password) {
    await this.waitForLoaded();
    await this.enterEmail(email);
    await this.enterPassword(password);
    // Ensure React state for both inputs updated before tapping Sign In
    if (!(await this.isSignInEnabled())) {
      await this.enterEmail(email);
      await this.enterPassword(password);
    }
    await this.waitForEnabled(this.signInButton, 10000);
    await this.safeHideKeyboard();
    await this.tapSignIn();
  }

  async getErrorMessage(timeout = 15000) {
    return this.getText(this.errorText, timeout);
  }
}
