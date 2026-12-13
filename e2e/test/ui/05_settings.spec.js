import { expect } from 'chai';
import { cleanupAllDesksForUser } from '../../src/api/cleanupHelper.js';
import { getTokenForUserA } from '../../src/api/firebaseAuth.js';
import { resetUserSettings, seedDesk } from '../../src/api/seedHelper.js';
import { assertUiEnv, env } from '../../src/config/env.js';
import { createAndroidDriver, forceStopApp, launchApp } from '../../src/driver/driverFactory.js';
import { ChatTabPage } from '../../src/pages/ChatTabPage.js';
import { DashboardPage } from '../../src/pages/DashboardPage.js';
import { DeskPage } from '../../src/pages/DeskPage.js';
import { LoginPage } from '../../src/pages/LoginPage.js';
import { ALL_SETTINGS_SECTIONS, SettingsPage } from '../../src/pages/SettingsPage.js';
import { runtimeContext } from '../../src/utils/mochaHooks.js';

describe('Settings & Persistence', function () {
  let driver;
  let udid;
  let tokenA;

  before(async function () {
    assertUiEnv();
    tokenA = await getTokenForUserA();
    await resetUserSettings(tokenA);
    await cleanupAllDesksForUser(tokenA);
  });

  afterEach(async function () {
    driver = null;
    await resetUserSettings(tokenA).catch(() => {});
    await cleanupAllDesksForUser(tokenA).catch(() => {});
  });

  it('@ui Every settings section opens and preference changes persist after relaunch', async function () {
    const { desk } = await seedDesk({
      token: tokenA,
      title: `QA Settings Desk ${Date.now()}`,
      withPdf: false,
    });

    const session = await createAndroidDriver({ clearState: true });
    driver = session.driver;
    udid = session.udid;
    runtimeContext.driver = driver;
    runtimeContext.udid = udid;

    const loginPage = new LoginPage(driver);
    const dashboardPage = new DashboardPage(driver);
    const settingsPage = new SettingsPage(driver);
    const deskPage = new DeskPage(driver);
    const chatPage = new ChatTabPage(driver);

    await loginPage.login(env.userA.email, env.userA.password);
    await dashboardPage.waitForLoaded(35000);
    await dashboardPage.openSettings();
    await settingsPage.waitForIndexLoaded();

    // Verify all 13 sections open cleanly
    for (const sec of ALL_SETTINGS_SECTIONS) {
      await settingsPage.openSection(sec.id, sec.expectedTitle);
      await settingsPage.goBack();
      await settingsPage.waitForIndexLoaded();
    }

    // Change Theme, Font Size, and Default Dashboard View in Appearance
    await settingsPage.openSection('appearance', 'Appearance');
    await settingsPage.selectTheme('dark');
    await settingsPage.selectFontSize('large');
    await settingsPage.selectDefaultView('list');
    await settingsPage.goBack();
    await settingsPage.waitForIndexLoaded();

    // Change Default Chat Mode in Study preferences
    await settingsPage.openSection('study', 'Study preferences');
    await settingsPage.selectDefaultChatMode('step_by_step');
    await settingsPage.closeToDashboard();
    await dashboardPage.waitForLoaded(20000);

    // Force-stop and relaunch to confirm persistence
    await forceStopApp(udid);
    await launchApp(udid);
    await dashboardPage.waitForLoaded(35000);

    // Dashboard should open in List view
    expect(await dashboardPage.isDeskRenderedInListView(desk.id, 15000)).to.equal(true);

    // Open Settings and verify Appearance & Study preferences persisted
    await dashboardPage.openSettings();
    await settingsPage.waitForIndexLoaded();
    await settingsPage.openSection('appearance', 'Appearance');
    expect(await settingsPage.isThemeSelected('dark')).to.equal(true);
    expect(await settingsPage.getFontSizeLabel()).to.include('Large');
    expect(await settingsPage.isDefaultViewSelected('list')).to.equal(true);
    await settingsPage.goBack();

    await settingsPage.openSection('study', 'Study preferences');
    expect(await settingsPage.getDefaultChatModeLabel()).to.include('Step-by-Step');
    await settingsPage.closeToDashboard();

    // Open Desk Chat and confirm default chat mode pill reflects Step-by-Step
    await dashboardPage.openDesk(desk.title);
    await deskPage.waitForLoaded();
    await chatPage.waitForLoaded();
    expect(await chatPage.getModeLabel()).to.include('Step-by-Step');
  });
});
