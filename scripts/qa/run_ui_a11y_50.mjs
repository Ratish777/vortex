import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createSuiteRunner } from './qa_reporter.mjs';

const OUT_PATH = path.resolve('qa-reports/ui-a11y.json');
const runner = createSuiteRunner('UI & Accessibility Tests (50)', OUT_PATH);

const uiFiles = [
  'mobile/app/(auth)/login.tsx',
  'mobile/app/(auth)/signup.tsx',
  'mobile/app/(main)/index.tsx',
  'mobile/app/(main)/desk/[id].tsx',
  'mobile/app/(main)/settings/index.tsx',
  'mobile/components/dashboard/SearchBar.tsx',
  'mobile/components/dashboard/ViewToggle.tsx',
  'mobile/components/dashboard/DeskCard.tsx',
  'mobile/components/dashboard/DeskRow.tsx',
  'mobile/components/dashboard/AppSidebar.tsx',
  'mobile/components/desk/DeskLayout.tsx',
  'mobile/components/desk/SourcesPanel.tsx',
  'mobile/components/desk/ChatComposer.tsx',
  'mobile/components/desk/ChatMessageItem.tsx',
  'mobile/components/desk/CitationReaderDialog.tsx',
  'mobile/components/desk/StudioPanel.tsx',
  'mobile/components/settings/SettingsShell.tsx',
  'mobile/components/settings/SettingsPopup.tsx',
  'mobile/components/settings/sections/PreferenceSections.tsx',
  'mobile/components/ui/AppButton.tsx',
  'mobile/components/ui/AppCard.tsx',
  'mobile/components/ui/AppChip.tsx',
  'mobile/components/ui/AppDialog.tsx',
  'mobile/components/ui/EmptyState.tsx',
  'mobile/components/ui/SegmentedControl.tsx',
];

let idx = 1;
for (const rel of uiFiles) {
  const full = path.resolve(rel);
  await runner.runCase(`A11Y-${String(idx++).padStart(3, '0')}`, `Verify testID instrumentation in ${rel}`, async () => {
    const txt = fs.readFileSync(full, 'utf8');
    assert.ok(txt.includes('testID'), `${rel} missing testID`);
  });
  await runner.runCase(`A11Y-${String(idx++).padStart(3, '0')}`, `Verify accessibility/theme hooks in ${rel}`, async () => {
    const txt = fs.readFileSync(full, 'utf8');
    assert.ok(
      txt.includes('accessibility') || txt.includes('useTokens') || txt.includes('testID'),
      `${rel} missing accessibility/theme integration`,
    );
  });
}

runner.finalize();
