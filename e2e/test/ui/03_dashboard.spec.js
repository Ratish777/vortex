import { expect } from 'chai';
import { cleanupAllDesksForUser } from '../../src/api/cleanupHelper.js';
import { getTokenForUserA, getTokenForUserB } from '../../src/api/firebaseAuth.js';
import { resetUserSettings, seedDesk } from '../../src/api/seedHelper.js';
import { assertUiEnv, env } from '../../src/config/env.js';
import { createAndroidDriver, forceStopApp, launchApp } from '../../src/driver/driverFactory.js';
import { DashboardPage } from '../../src/pages/DashboardPage.js';
import { LoginPage } from '../../src/pages/LoginPage.js';
import { runtimeContext } from '../../src/utils/mochaHooks.js';

describe('Dashboard Management', function () {
  let driver;
  let udid;
  let tokenA;
  let tokenB;
  let loginPage;
  let dashboardPage;

  before(async function () {
    assertUiEnv();
    [tokenA, tokenB] = await Promise.all([getTokenForUserA(), getTokenForUserB()]);
    await Promise.all([resetUserSettings(tokenA), resetUserSettings(tokenB)]);
    await Promise.all([cleanupAllDesksForUser(tokenA), cleanupAllDesksForUser(tokenB)]);
  });

  afterEach(async function () {
    driver = null;
    await cleanupAllDesksForUser(tokenA).catch(() => {});
    await cleanupAllDesksForUser(tokenB).catch(() => {});
    await resetUserSettings(tokenA).catch(() => {});
  });

  async function loginAs(email, password) {
    const session = await createAndroidDriver({ clearState: true });
    driver = session.driver;
    udid = session.udid;
    runtimeContext.driver = driver;
    runtimeContext.udid = udid;
    loginPage = new LoginPage(driver);
    dashboardPage = new DashboardPage(driver);
    await loginPage.login(email, password);
    await dashboardPage.waitForLoaded(35000);
  }

  it('@ui Empty state appears when user has zero Desks', async function () {
    await loginAs(env.userB.email, env.userB.password);
    await dashboardPage.waitForEmptyState(15000);
    expect(await dashboardPage.isVisible(dashboardPage.emptyState, 2000)).to.equal(true);
  });

  it('@ui Create Desk, search filter, rename, archive, and delete with confirmation', async function () {
    const deskTitle = `QA Physics ${Date.now()}`;
    const renamedTitle = `${deskTitle} II`;

    // Seed an extra Desk via API so search filtering has 2 distinct Desks
    await seedDesk({ token: tokenA, title: `QA Chemistry ${Date.now()}` });

    await loginAs(env.userA.email, env.userA.password);

    // Create a Desk in UI
    await dashboardPage.createDesk(deskTitle, 'Mechanics and waves');
    expect(await dashboardPage.isVisible(dashboardPage.deskItemByTitle(deskTitle), 3000)).to.equal(true);

    // Search filters down to matching Desk, and non-matching query shows empty state
    await dashboardPage.searchDesks('Physics');
    await dashboardPage.waitForVisible(dashboardPage.deskItemByTitle(deskTitle), 10000);
    await dashboardPage.searchDesks('ZZZ_NO_MATCH_999');
    await dashboardPage.waitForEmptyState(10000);
    await dashboardPage.clearSearch();
    await dashboardPage.waitForVisible(dashboardPage.deskItemByTitle(deskTitle), 10000);

    // Rename Desk
    await dashboardPage.renameDesk(deskTitle, renamedTitle);
    expect(await dashboardPage.isVisible(dashboardPage.deskItemByTitle(renamedTitle), 3000)).to.equal(true);

    // Archive Desk -> disappears from active list, visible in Archived Desks view
    await dashboardPage.archiveDesk(renamedTitle);
    await dashboardPage.toggleArchivedDesksView();
    await dashboardPage.waitForVisible(dashboardPage.deskItemByTitle(renamedTitle), 15000);

    // Delete Desk with DELETE confirmation
    await dashboardPage.deleteDeskWithConfirmation(renamedTitle);
    expect(await dashboardPage.isVisible(dashboardPage.deskItemByTitle(renamedTitle), 1500)).to.equal(false);
  });

  it('@ui Tile or List view toggle persists after force-stop and relaunch', async function () {
    const { desk } = await seedDesk({ token: tokenA, title: `QA View Toggle ${Date.now()}` });

    await loginAs(env.userA.email, env.userA.password);
    expect(await dashboardPage.isDeskRenderedInTileView(desk.id)).to.equal(true);

    // Switch to List view
    await dashboardPage.toggleToListView();
    expect(await dashboardPage.isDeskRenderedInListView(desk.id, 10000)).to.equal(true);

    // Relaunch app and verify List view persisted
    await forceStopApp(udid);
    await launchApp(udid);
    await dashboardPage.waitForLoaded(35000);
    expect(await dashboardPage.isDeskRenderedInListView(desk.id, 15000)).to.equal(true);
    expect(await dashboardPage.isToggleSelected('list')).to.equal(true);
  });
});
