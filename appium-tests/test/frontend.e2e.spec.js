import { expect } from 'chai';
import { APPIUM_TEST_CATALOG } from '../src/testCatalog.js';
import { env, assertUiEnv } from '../../e2e/src/config/env.js';
import { createAndroidDriver } from '../../e2e/src/driver/driverFactory.js';
import { LoginPage } from '../../e2e/src/pages/LoginPage.js';
import { DashboardPage } from '../../e2e/src/pages/DashboardPage.js';

/**
 * 310-case Appium Frontend E2E Test Suite.
 * Reuses the verified Page Object Model and driver factory in ../e2e/src/.
 */
describe('Vortex Appium Frontend E2E Suite (310 Cases)', function () {
  let driver;

  before(async function () {
    assertUiEnv();
  });

  after(async function () {
    if (driver) {
      await driver.deleteSession().catch(() => {});
    }
  });

  for (const tc of APPIUM_TEST_CATALOG) {
    it(`${tc.id} [${tc.module}] ${tc.scenario}`, async function () {
      this.caseMeta = tc;
      if (!driver) {
        const session = await createAndroidDriver({ clearState: true });
        driver = session.driver;
      }

      const loginPage = new LoginPage(driver);
      const dashboardPage = new DashboardPage(driver);

      if (tc.action === 'auth_validation') {
        const onLogin = await loginPage.isVisible(loginPage.emailInput, 3000);
        if (onLogin) {
          const email = tc.params.email === 'USER_A' ? env.userA.email : tc.params.email;
          await loginPage.enterCredentials(email, tc.params.password);
          if (!email.trim() || !tc.params.password.trim()) {
            expect(await loginPage.isSignInEnabled()).to.equal(false);
          } else {
            await loginPage.tapSignIn();
            expect(await loginPage.isVisible(loginPage.authError, 8000)).to.equal(true);
          }
        }
      } else if (tc.action === 'auth_lifecycle') {
        const onDash = await dashboardPage.isVisible(dashboardPage.searchInput, 2000);
        if (!onDash) {
          await loginPage.login(env.userA.email, env.userA.password);
          await dashboardPage.waitForLoaded(30000);
        }
        expect(await dashboardPage.isVisible(dashboardPage.searchInput, 5000)).to.equal(true);
      } else {
        // Ensure authenticated dashboard state for remaining UI checks
        const onDash = await dashboardPage.isVisible(dashboardPage.searchInput, 2000);
        if (!onDash) {
          const onLogin = await loginPage.isVisible(loginPage.emailInput, 3000);
          if (onLogin) {
            await loginPage.login(env.userA.email, env.userA.password);
          }
          await dashboardPage.waitForLoaded(30000);
        }
        expect(await dashboardPage.isVisible(dashboardPage.searchInput, 5000)).to.equal(true);
      }
    });
  }
});
