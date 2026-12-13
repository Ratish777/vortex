# Vortex End-to-End Test Suite

Automated **API** (`Mocha` + `fetch`) and **Android UI** (`Appium 2` + `UiAutomator2` + `WebdriverIO` + `Page Object Model`) test suite for Vortex.

## Prerequisites

- **Node.js 20+** and `npm`
- **Java 17+** (JDK)
- **Android SDK** (`adb`, `emulator`) with an Android Emulator AVD or physical Android device (USB debugging enabled)
- **Standalone Preview / Release APK** (not the Expo Dev Client), e.g. `mobile/android/app/build/outputs/apk/release/app-release.apk`
- **Running Vortex Backend** + MongoDB at `BACKEND_URL` (default `http://localhost:8000`)

## Setup

### 1. Install dependencies & Appium UiAutomator2 driver

**Windows 11 (PowerShell):**
```powershell
cd e2e
npm install
npx appium driver install uiautomator2@3
Copy-Item .env.example .env
```

**Linux / macOS:**
```bash
cd e2e
npm install
npx appium driver install uiautomator2@3
cp .env.example .env
```

Edit `e2e/.env` and fill in `FIREBASE_API_KEY`, `TEST_USER_A_EMAIL/PASSWORD`, `TEST_USER_B_EMAIL/PASSWORD`, and `APK_PATH`. Leave `DEVICE_NAME=` empty to auto-detect with `adb`.

### 2. Locator Mapping on Android

On React Native Android (`UiAutomator2`):
- `testID="..."` maps to Android `resource-id` (matched in `BasePage` via `new UiSelector().resourceId("...")`).
- `accessibilityLabel="..."` maps to Android `content-desc` (matched via `~...` or `descriptionContains`).

All locators live inside `src/pages/*.js`.

## Running Tests

### API Tests only (`@api`, no Android device needed)

**PowerShell:**
```powershell
cd e2e
npm run test:api
```

**Linux:**
```bash
cd e2e
npm run test:api
```

### UI / Smoke / AI Tests (Android Emulator or Device)

Start Appium 2 in one terminal:

**PowerShell:**
```powershell
cd e2e
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
npx appium --port 4723 --relaxed-security
```

**Linux:**
```bash
cd e2e
npx appium --port 4723 --relaxed-security
```

Ensure `adb reverse tcp:8000 tcp:8000` is active (the driver factory sets this up automatically when `BACKEND_URL` uses `localhost`), then run tests in a second terminal:

**PowerShell:**
```powershell
cd e2e
npm run test:smoke   # @smoke only
npm run test:ui      # @smoke and @ui (CI-safe)
npm run test:ai      # @ai tests only (local only, calls Gemini, 1 retry)
npm run test:all     # Full local run (@api + @smoke + @ui + @ai)
```

**Linux:**
```bash
cd e2e
npm run test:smoke
npm run test:ui
npm run test:ai
npm run test:all
```

## Reports & Failure Artifacts

- **HTML Report**: `e2e/reports/mochawesome/*.html` (includes failure screenshots and screen names)
- **Excel Report**: `e2e/reports/Vortex_E2E_Report.xlsx` with 3 sheets:
  1. `Summary` (date, device, Android version, total, passed, failed, skipped, pass %, duration)
  2. `Test Cases` (ID, module, scenario, tag, status, duration)
  3. `Failed Tests` (name, reason, screenshot path)
- **Failure Artifacts**: On every failed test, saved to `e2e/reports/failures/<test-name>/`:
  - `screenshot.png`
  - `page-source.xml`
  - `logcat.txt` (including `ReactNativeJS` errors)
  - `screen-name.txt`
  - `stack-trace.txt`
