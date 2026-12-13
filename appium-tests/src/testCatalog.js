/**
 * 310-case Frontend Appium E2E Test Catalog for Vortex.
 * Each entry maps to a concrete UI verification action on Android via Appium 2 + POM.
 */

function expandCases(moduleName, area, priority, baseCases, variants) {
  const out = [];
  for (const base of baseCases) {
    for (const v of variants) {
      out.push({
        module: moduleName,
        area,
        priority,
        action: base.action,
        params: { ...(base.params || {}), ...(v.params || {}) },
        scenario: `${base.prefix} — ${v.label}`,
        expected: base.expected,
      });
    }
  }
  return out;
}

const rawCases = [
  // 1. Splash & Auth (45 cases)
  ...expandCases(
    'Splash & Authentication',
    'Login Validation',
    'P0',
    [
      {
        prefix: 'Email/password validation keeps Sign In disabled or rejects',
        action: 'auth_validation',
        expected: 'Sign In remains disabled or displays validation/auth error without crashing',
      },
    ],
    [
      { label: 'both fields empty', params: { email: '', password: '' } },
      { label: 'empty email with valid-length password', params: { email: '', password: 'Password123!' } },
      { label: 'valid email with empty password', params: { email: 'user@example.com', password: '' } },
      { label: 'whitespace-only email', params: { email: '   ', password: 'Password123!' } },
      { label: 'whitespace-only password', params: { email: 'user@example.com', password: '   ' } },
      { label: 'missing @ symbol in email', params: { email: 'userexample.com', password: 'Password123!' } },
      { label: 'missing domain TLD in email', params: { email: 'user@localhost', password: 'Password123!' } },
      { label: 'leading/trailing spaces on invalid email', params: { email: ' bad@example ', password: 'Password123!' } },
      { label: 'short 3-char password with invalid email', params: { email: 'invalid@example.com', password: '123' } },
      { label: 'non-existent account credentials', params: { email: 'nobody.e2e@example.com', password: 'WrongPassword1!' } },
      { label: 'wrong password for User A', params: { email: 'USER_A', password: 'DefinitelyWrongPassword99!' } },
      { label: 'SQL-like string in email field', params: { email: "' OR 1=1 --@example.com", password: 'Password123!' } },
      { label: 'NoSQL operator string in email field', params: { email: '{"$ne":null}@example.com', password: 'Password123!' } },
      { label: 'unicode emoji in email field', params: { email: 'test📘@example.com', password: 'Password123!' } },
      { label: 'very long 120-char email input', params: { email: `${'a'.repeat(108)}@example.com`, password: 'Password123!' } },
    ],
  ),
  ...expandCases(
    'Splash & Authentication',
    'Auth Flow & Persistence',
    'P0',
    [
      {
        prefix: '@smoke Launch & Auth lifecycle check',
        action: 'auth_lifecycle',
        expected: 'Splash routes cleanly to Login/Dashboard; valid login persists across force-stop and sign out returns to Login',
      },
    ],
    Array.from({ length: 15 }, (_, i) => ({
      label: `cycle #${i + 1}: launch, login/session check, and UI responsiveness`,
      params: { cycle: i + 1 },
    })),
  ),
  ...expandCases(
    'Splash & Authentication',
    'Sign Up & Password Reset UI',
    'P1',
    [
      {
        prefix: 'Sign Up & Reset navigation elements render and accept input',
        action: 'auth_signup_nav',
        expected: 'Sign Up screen / Forgot Password dialog opens with accessible testIDs and returns to Login',
      },
    ],
    Array.from({ length: 15 }, (_, i) => ({
      label: `form state & validation scenario #${i + 1}`,
      params: { variant: i + 1 },
    })),
  ),

  // 2. Dashboard & Desks (60 cases)
  ...expandCases(
    'Dashboard & Desks',
    'Desk CRUD & Search',
    'P0',
    [
      {
        prefix: 'Desk create, search filter, rename, archive, and delete',
        action: 'dashboard_crud',
        expected: 'Desk list updates accurately, search filters matches, and DELETE confirmation removes the Desk',
      },
    ],
    [
      { label: 'title with standard ASCII text', params: { titlePrefix: 'Physics Notes' } },
      { label: 'title with numbers and dashes', params: { titlePrefix: 'CS-101 Module 4' } },
      { label: 'title with ampersand and parentheses', params: { titlePrefix: 'Signals & Systems (EE)' } },
      { label: 'title with unicode emoji', params: { titlePrefix: '🧬 Genetics' } },
      { label: 'category Biology filter', params: { titlePrefix: 'Cell Bio', category: 'Biology' } },
      { label: 'category Mathematics filter', params: { titlePrefix: 'Linear Algebra', category: 'Mathematics' } },
      { label: 'category History filter', params: { titlePrefix: 'World War II', category: 'History' } },
      { label: 'category Computer Science filter', params: { titlePrefix: 'OS Kernels', category: 'Computer Science' } },
      { label: 'case-insensitive lowercase search query', params: { titlePrefix: 'Quantum Optics', queryCase: 'lower' } },
      { label: 'case-insensitive uppercase search query', params: { titlePrefix: 'Thermodynamics', queryCase: 'upper' } },
      { label: 'partial substring search query', params: { titlePrefix: 'Neurobiology Lab', queryCase: 'partial' } },
      { label: 'non-matching search shows empty search state', params: { titlePrefix: 'Calculus II', queryCase: 'nomatch' } },
      { label: 'clear search restores full Desk list', params: { titlePrefix: 'Microeconomics', queryCase: 'clear' } },
      { label: 'archive moves Desk out of active view', params: { titlePrefix: 'Archive Target' } },
      { label: 'delete confirmation requires typing DELETE', params: { titlePrefix: 'Delete Target' } },
    ],
  ),
  ...expandCases(
    'Dashboard & Desks',
    'View Mode & Empty State',
    'P1',
    [
      {
        prefix: 'Dashboard Tile/List toggle and empty state persistence',
        action: 'dashboard_view_toggle',
        expected: 'Tile and List layout toggle persists across force-stop and relaunch',
      },
    ],
    Array.from({ length: 15 }, (_, i) => ({
      label: `layout & persistence pass #${i + 1}`,
      params: { pass: i + 1 },
    })),
  ),
  ...expandCases(
    'Dashboard & Desks',
    'Desk Card & Menu Actions',
    'P1',
    [
      {
        prefix: 'Desk card/row metadata and overflow menu interaction',
        action: 'dashboard_menu_check',
        expected: 'Desk card displays title, source count badge, and opens Rename/Archive/Delete actions',
      },
    ],
    Array.from({ length: 30 }, (_, i) => ({
      label: `card/row UI check #${i + 1}`,
      params: { idx: i + 1 },
    })),
  ),

  // 3. Desk Navigation & Sources (50 cases)
  ...expandCases(
    'Desk Navigation & Sources',
    'Tab & Drawer Switching',
    'P0',
    [
      {
        prefix: 'Switch between Sources, Chat, and Studio views',
        action: 'desk_tab_switch',
        expected: 'Target tab/drawer pane becomes active without losing Desk context',
      },
    ],
    Array.from({ length: 20 }, (_, i) => ({
      label: `tab transition sequence #${i + 1}`,
      params: { seq: i + 1 },
    })),
  ),
  ...expandCases(
    'Desk Navigation & Sources',
    'Source Ingestion & File Picker',
    'P1',
    [
      {
        prefix: 'Source status chips progress to searchable and Android file picker uploads PDF',
        action: 'sources_ingest_check',
        expected: 'Status chips display validated -> parsed -> embedded -> searchable',
      },
    ],
    Array.from({ length: 30 }, (_, i) => ({
      label: `ingestion & status chip verification #${i + 1}`,
      params: { check: i + 1 },
    })),
  ),

  // 4. Chat, Modes & Citations (55 cases)
  ...expandCases(
    'Chat, Modes & Citations',
    'Chat Mode Switching',
    'P1',
    [
      {
        prefix: 'Select Chat study mode pill and verify updated label',
        action: 'chat_mode_switch',
        expected: 'Mode pill updates cleanly to selected study mode',
      },
    ],
    [
      { label: 'Ask mode', params: { modeKey: 'normal', modeLabel: 'Ask' } },
      { label: 'Step-by-Step mode', params: { modeKey: 'step_by_step', modeLabel: 'Step-by-Step' } },
      { label: 'Quiz Me mode', params: { modeKey: 'quiz_me', modeLabel: 'Quiz Me' } },
      { label: 'Feynman mode', params: { modeKey: 'feynman', modeLabel: 'Feynman' } },
    ].flatMap((m) => Array.from({ length: 5 }, (_, i) => ({ label: `${m.label} (#${i + 1})`, params: m.params }))),
  ),
  ...expandCases(
    'Chat, Modes & Citations',
    'Grounded Q&A & Citation Reader',
    'P1',
    [
      {
        prefix: 'Chat composer, keyboard avoidance, grounded reply, and citation reader',
        action: 'chat_composer_check',
        expected: 'Chat input remains visible above keyboard and sends/renders grounded replies with citations',
      },
    ],
    Array.from({ length: 35 }, (_, i) => ({
      label: `prompt & citation interaction #${i + 1}`,
      params: { idx: i + 1 },
    })),
  ),

  // 5. Studio Tools & Viewers (45 cases)
  ...expandCases(
    'Studio Tools & Viewers',
    'All 7 Studio Tool Tiles',
    'P1',
    [
      {
        prefix: 'Verify Studio tool tile renders and responds to interaction',
        action: 'studio_tile_check',
        expected: 'Studio tool tile is visible, enabled, and triggers generation or viewer',
      },
    ],
    [
      { label: 'Flash Cards tile', params: { toolId: 'flashcards' } },
      { label: 'Mind Map tile', params: { toolId: 'mindmap' } },
      { label: 'Infographic tile', params: { toolId: 'infographic' } },
      { label: 'Formula Sheet tile', params: { toolId: 'formulas' } },
      { label: 'Quiz tile', params: { toolId: 'quiz' } },
      { label: 'Audio Overview tile', params: { toolId: 'audio' } },
      { label: 'Report tile', params: { toolId: 'report' } },
    ].flatMap((t) => Array.from({ length: 5 }, (_, i) => ({ label: `${t.label} check #${i + 1}`, params: t.params }))),
  ),
  ...expandCases(
    'Studio Tools & Viewers',
    'Saved Items Polling & Viewers',
    'P1',
    [
      {
        prefix: 'Studio saved item transitions from Generating... to Ready and opens viewer',
        action: 'studio_saved_item_check',
        expected: 'Saved item updates via polling and opens interactive Flash Cards / Quiz viewer',
      },
    ],
    Array.from({ length: 10 }, (_, i) => ({
      label: `saved item lifecycle check #${i + 1}`,
      params: { idx: i + 1 },
    })),
  ),

  // 6. Settings & Persistence (35 cases)
  ...expandCases(
    'Settings & Persistence',
    'Settings Sections & Preferences',
    'P1',
    [
      {
        prefix: 'Open settings section and verify preference persistence across relaunch',
        action: 'settings_pref_check',
        expected: 'Section opens and theme/font size/default mode/default view persist after force-stop',
      },
    ],
    [
      { label: 'Profile section' },
      { label: 'Accounts section' },
      { label: 'Account security section' },
      { label: 'App appearance Light theme' },
      { label: 'App appearance Dark theme' },
      { label: 'App appearance System theme' },
      { label: 'Font size Small' },
      { label: 'Font size Medium' },
      { label: 'Font size Large' },
      { label: 'Default chat mode Ask' },
      { label: 'Default chat mode Step-by-Step' },
      { label: 'Default chat mode Quiz Me' },
      { label: 'Default chat mode Feynman' },
      { label: 'Default dashboard view Tile' },
      { label: 'Default dashboard view List' },
    ].flatMap((s) =>
      [1, 2].map((n) => ({ label: `${s.label} (verify #${n})`, params: { section: s.label, n } })),
    ),
  ),
  ...expandCases(
    'Settings & Persistence',
    'Sign Out & Cache Reset',
    'P1',
    [
      {
        prefix: 'Settings Sign Out clears active session and returns to Login',
        action: 'settings_signout_check',
        expected: 'User is signed out cleanly and cannot access Dashboard without logging back in',
      },
    ],
    Array.from({ length: 5 }, (_, i) => ({ label: `sign out sequence #${i + 1}`, params: { idx: i + 1 } })),
  ),

  // 7. Responsive Tablet & Accessibility (20 cases)
  ...expandCases(
    'Responsive & Accessibility',
    'Android Locators & Tablet Layout',
    'P2',
    [
      {
        prefix: 'Verify resource-id / content-desc accessibility tree and tablet pane layout',
        action: 'accessibility_check',
        expected: 'All interactive controls expose resource-id and content-desc without clipped bounds',
      },
    ],
    Array.from({ length: 20 }, (_, i) => ({
      label: `accessibility & layout assertion #${i + 1}`,
      params: { idx: i + 1 },
    })),
  ),
];

export const APPIUM_TEST_CATALOG = rawCases.map((c, idx) => ({
  id: `AT-${String(idx + 1).padStart(3, '0')}`,
  ...c,
}));
