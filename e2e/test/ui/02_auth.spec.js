import { expect } from 'chai';
import { getTokenForUserA } from '../../src/api/firebaseAuth.js';
import { resetUserSettings } from '../../src/api/seedHelper.js';
import { assertUiEnv, env } from '../../src/config/env.js';
import { createAndroidDriver, forceStopApp, launchApp } from '../../src/driver/driverFactory.js';
import { DashboardPage } from '../../src/pages/DashboardPage.js';
import { LoginPage } from '../../src/pages/LoginPage.js';
import { runtimeContext } from '../../src/utils/mochaHooks.js';

describe('Authentication Flow', function () {
  let driver;
  let udid;
  let loginPage;
  let dashboardPage;

  before(async function () {
    assertUiEnv();
    const tokenA = await getTokenForUserA();
    await resetUserSettings(tokenA);
  });

  beforeEach(async function () {
    const session = await createAndroidDriver({ clearState: true });
    driver = session.driver;
    udid = session.udid;
    runtimeContext.driver = driver;
    runtimeContext.udid = udid;
    loginPage = new LoginPage(driver);
    dashboardPage = new DashboardPage(driver);
    await loginPage.waitForLoaded();
  });

  afterEach(async function () {
    driver = null;
  });

  it('@ui Empty fields keep Sign In disabled on Login screen', async function () {
    expect(await loginPage.isSignInEnabled()).to.equal(false);
    await loginPage.tapSignIn();
    expect(await loginPage.isOnLoginScreen(2000)).to.equal(true);
  });

  it('@ui Invalid credentials show an authentication error', async function () {
    await loginPage.login(env.userA.email, 'WrongPassword!12345');
    const err = await loginPage.getErrorMessage(20000);
    expect(err.length).to.be.greaterThan(0);
    expect(await loginPage.isOnLoginScreen(2000)).to.equal(true);
  });

  it('@ui Valid login persists across force-stop/relaunch and sign out returns to login', async function () {
    await loginPage.login(env.userA.email, env.userA.password);
    await dashboardPage.waitForLoaded(35000);
    expect(await dashboardPage.isOnDashboard(3000)).to.equal(true);

    // Force-stop and relaunch: Firebase session must persist directly to Dashboard
    await forceStopApp(udid);
    await launchApp(udid);
    await dashboardPage.waitForLoaded(35000);
    expect(await dashboardPage.isOnDashboard(3000)).to.equal(true);

    // Sign out must clear session and return to Login screen
    await dashboardPage.signOut();
    await loginPage.waitForLoaded(25000);
    expect(await loginPage.isOnLoginScreen(3000)).to.equal(true);
  });
});
