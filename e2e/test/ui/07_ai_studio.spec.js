import { expect } from 'chai';
import { cleanupAllDesksForUser } from '../../src/api/cleanupHelper.js';
import { getTokenForUserA } from '../../src/api/firebaseAuth.js';
import { resetUserSettings, seedDesk } from '../../src/api/seedHelper.js';
import { assertUiEnv, env } from '../../src/config/env.js';
import { createAndroidDriver } from '../../src/driver/driverFactory.js';
import { DashboardPage } from '../../src/pages/DashboardPage.js';
import { DeskPage } from '../../src/pages/DeskPage.js';
import { LoginPage } from '../../src/pages/LoginPage.js';
import { StudioTabPage } from '../../src/pages/StudioTabPage.js';
import { runtimeContext } from '../../src/utils/mochaHooks.js';

describe('AI Studio Suite (Local Only)', function () {
  this.retries(1);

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

  it('@ai All 7 Studio tool tiles are accessible and generating Flash Cards + Quiz creates saved items', async function () {
    const { desk } = await seedDesk({
      token: tokenA,
      title: `QA AI Studio ${Date.now()}`,
      withPdf: true,
      waitUntilReady: true,
    });

    const session = await createAndroidDriver({ clearState: true });
    driver = session.driver;
    udid = session.udid;
    runtimeContext.driver = driver;
    runtimeContext.udid = udid;

    const loginPage = new LoginPage(driver);
    const dashboardPage = new DashboardPage(driver);
    const deskPage = new DeskPage(driver);
    const studioPage = new StudioTabPage(driver);

    await loginPage.login(env.userA.email, env.userA.password);
    await dashboardPage.waitForLoaded(35000);
    await dashboardPage.openDesk(desk.title);
    await deskPage.waitForLoaded();
    await deskPage.switchToStudio();
    await studioPage.waitForLoaded();

    // Confirm all 7 Studio tool tiles exist
    await studioPage.verifyAll7ToolTilesPresent();

    // Generate Flash Cards -> wait for saved item -> open & close viewer
    await studioPage.generateToolAndWait('flashcards', 'Flash Cards', 150000);
    await studioPage.openSavedItem('flashcards');
    await studioPage.closeSavedItemViewer();

    // Generate Quiz -> wait for saved item -> open & close viewer
    await studioPage.generateToolAndWait('quiz', 'Quiz', 150000);
    await studioPage.openSavedItem('quiz');
    await studioPage.closeSavedItemViewer();
  });
});
