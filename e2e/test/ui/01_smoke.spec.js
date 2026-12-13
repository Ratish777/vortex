import { expect } from 'chai';
import { assertUiEnv } from '../../src/config/env.js';
import { createAndroidDriver } from '../../src/driver/driverFactory.js';
import { DashboardPage } from '../../src/pages/DashboardPage.js';
import { LoginPage } from '../../src/pages/LoginPage.js';
import { runtimeContext } from '../../src/utils/mochaHooks.js';

describe('Smoke Suite', function () {
  let driver;
  let udid;

  before(function () {
    assertUiEnv();
  });

  afterEach(async function () {
    driver = null;
  });

  it('@smoke App installs, launches, and lands on Login or Dashboard', async function () {
    const session = await createAndroidDriver({ clearState: true });
    driver = session.driver;
    udid = session.udid;
    runtimeContext.driver = driver;
    runtimeContext.udid = udid;

    const loginPage = new LoginPage(driver);
    const dashboardPage = new DashboardPage(driver);

    const matched = await loginPage.waitForAnyVisible(
      [loginPage.emailInput, dashboardPage.viewToggleTile, dashboardPage.privacyAcceptBtn],
      35000,
    );
    expect(matched).to.not.be.null;

    const onLogin = await loginPage.isOnLoginScreen(2000);
    const onDashboard = (await dashboardPage.isOnDashboard(2000)) || (await dashboardPage.isVisible(dashboardPage.privacyAcceptBtn, 1000));
    expect(onLogin || onDashboard, 'First screen must be Login or Dashboard').to.equal(true);
  });
});
