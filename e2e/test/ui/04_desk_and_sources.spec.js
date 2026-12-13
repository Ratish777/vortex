import path from 'node:path';
import { expect } from 'chai';
import { cleanupAllDesksForUser } from '../../src/api/cleanupHelper.js';
import { getTokenForUserA } from '../../src/api/firebaseAuth.js';
import { resetUserSettings, seedDesk } from '../../src/api/seedHelper.js';
import { assertUiEnv, env } from '../../src/config/env.js';
import { createAndroidDriver, pushFileToDownloads } from '../../src/driver/driverFactory.js';
import { ChatTabPage } from '../../src/pages/ChatTabPage.js';
import { DashboardPage } from '../../src/pages/DashboardPage.js';
import { DeskPage } from '../../src/pages/DeskPage.js';
import { LoginPage } from '../../src/pages/LoginPage.js';
import { SourcesTabPage } from '../../src/pages/SourcesTabPage.js';
import { StudioTabPage } from '../../src/pages/StudioTabPage.js';
import { runtimeContext } from '../../src/utils/mochaHooks.js';

describe('Desk Tabs and Sources Flow', function () {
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
    await cleanupAllDesksForUser(tokenA).catch(() => {});
  });

  it('@ui Switch between Sources, Chat, and Studio tabs and verify seeded source reaches searchable', async function () {
    const { desk, source } = await seedDesk({
      token: tokenA,
      title: `QA Desk Tabs ${Date.now()}`,
      withPdf: true,
      waitUntilReady: false,
    });

    const session = await createAndroidDriver({ clearState: true });
    driver = session.driver;
    udid = session.udid;
    runtimeContext.driver = driver;
    runtimeContext.udid = udid;

    const loginPage = new LoginPage(driver);
    const dashboardPage = new DashboardPage(driver);
    const deskPage = new DeskPage(driver);
    const sourcesPage = new SourcesTabPage(driver);
    const chatPage = new ChatTabPage(driver);
    const studioPage = new StudioTabPage(driver);

    await loginPage.login(env.userA.email, env.userA.password);
    await dashboardPage.waitForLoaded(35000);
    await dashboardPage.openDesk(desk.title);
    await deskPage.waitForLoaded();

    // Switch to Sources tab and confirm status chip reaches searchable / Enriched
    await deskPage.switchToSources();
    await sourcesPage.waitForLoaded();
    await sourcesPage.waitForSourceVisible('vortex_study_facts.pdf');
    await sourcesPage.waitForSourceSearchable(source.id, 120000);

    // Switch to Studio tab
    await deskPage.switchToStudio();
    await studioPage.waitForLoaded();

    // Switch back to Chat tab
    await deskPage.switchToChat();
    await chatPage.waitForLoaded();
  });

  it('@ui Upload a PDF fixture via Android file picker from /sdcard/Download', async function () {
    const { desk } = await seedDesk({
      token: tokenA,
      title: `QA Picker Upload ${Date.now()}`,
      withPdf: false,
    });

    const session = await createAndroidDriver({ clearState: true });
    driver = session.driver;
    udid = session.udid;
    runtimeContext.driver = driver;
    runtimeContext.udid = udid;

    const remoteFilename = `vortex_picker_${Date.now()}.pdf`;
    await pushFileToDownloads(udid, path.join(env.fixturesDir, 'vortex_study_facts.pdf'), remoteFilename);

    const loginPage = new LoginPage(driver);
    const dashboardPage = new DashboardPage(driver);
    const deskPage = new DeskPage(driver);
    const sourcesPage = new SourcesTabPage(driver);

    await loginPage.login(env.userA.email, env.userA.password);
    await dashboardPage.waitForLoaded(35000);
    await dashboardPage.openDesk(desk.title);
    await deskPage.waitForLoaded();

    await deskPage.switchToSources();
    await sourcesPage.waitForLoaded();
    await sourcesPage.uploadFileViaAndroidPicker(remoteFilename);
    await sourcesPage.waitForSourceSearchable(null, 120000);
  });
});
