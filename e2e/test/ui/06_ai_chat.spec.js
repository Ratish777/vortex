import { expect } from 'chai';
import { cleanupAllDesksForUser } from '../../src/api/cleanupHelper.js';
import { getTokenForUserA } from '../../src/api/firebaseAuth.js';
import { resetUserSettings, seedDesk } from '../../src/api/seedHelper.js';
import { assertUiEnv, env } from '../../src/config/env.js';
import { createAndroidDriver } from '../../src/driver/driverFactory.js';
import { ChatTabPage } from '../../src/pages/ChatTabPage.js';
import { DashboardPage } from '../../src/pages/DashboardPage.js';
import { DeskPage } from '../../src/pages/DeskPage.js';
import { LoginPage } from '../../src/pages/LoginPage.js';
import { runtimeContext } from '../../src/utils/mochaHooks.js';

describe('AI Chat Suite (Local Only)', function () {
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

  it('@ai Grounded chat streams answer with citation reader, rejects off-topic, and switches modes', async function () {
    const { desk } = await seedDesk({
      token: tokenA,
      title: `QA AI Chat ${Date.now()}`,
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
    const chatPage = new ChatTabPage(driver);

    await loginPage.login(env.userA.email, env.userA.password);
    await dashboardPage.waitForLoaded(35000);
    await dashboardPage.openDesk(desk.title);
    await deskPage.waitForLoaded();
    await deskPage.switchToChat();
    await chatPage.waitForLoaded();

    // 1. Grounded question about fixture PDF
    await chatPage.askQuestion(
      'What is Tsirelson bound in the CHSH inequality and what resources are needed for quantum teleportation?',
      120000,
    );
    const groundedReply = await chatPage.getLatestAssistantText();
    expect(groundedReply.trim().length).to.be.greaterThan(20);

    // 2. Verify citation chip appears and tapping it opens the page reader dialog
    await chatPage.tapCitationAndVerifyReader();
    await chatPage.closeCitationReader();

    // 3. Off-topic question returns a "not found / not covered" style reply
    await chatPage.askQuestion('Who won the 1998 FIFA World Cup final in Paris?', 90000);
    const offTopicReply = (await chatPage.getLatestAssistantText()).toLowerCase();
    expect(offTopicReply.length).to.be.greaterThan(10);
    const hasNotFoundTone =
      offTopicReply.includes('not') ||
      offTopicReply.includes("don't") ||
      offTopicReply.includes('cannot') ||
      offTopicReply.includes('no information') ||
      offTopicReply.includes('upload') ||
      offTopicReply.includes('source');
    expect(hasNotFoundTone, `Expected grounded refusal, got: ${offTopicReply}`).to.equal(true);

    // 4. Switching modes updates the selected mode pill label
    await chatPage.switchMode('step_by_step', 'Step-by-Step');
    expect(await chatPage.getModeLabel()).to.include('Step-by-Step');

    await chatPage.switchMode('quiz_me', 'Quiz Me');
    expect(await chatPage.getModeLabel()).to.include('Quiz Me');

    await chatPage.switchMode('feynman', 'Feynman');
    expect(await chatPage.getModeLabel()).to.include('Feynman');

    await chatPage.switchMode('normal', 'Ask');
    expect(await chatPage.getModeLabel()).to.include('Ask');
  });
});
