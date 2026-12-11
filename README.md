# Vortex

AI study app for university students (Expo React Native + FastAPI + RAG).

## Prerequisites (Windows 11)

- Python 3.11+ (`python -m venv`)
- Node.js 20+ & npm
- Docker Desktop (WSL2) for local MongoDB Atlas (`mongodb/mongodb-atlas-local`) and optional Redis
- Android SDK / Emulator or EAS Development Build APK for mobile testing

## Quick Start (Phase 0)

### 1. Environment

```powershell
Copy-Item .env.example .env
```

### 2. Local Database (Docker)

```powershell
docker compose up -d
# Optional Redis:
docker compose --profile redis up -d
```

### 3. Backend (`backend/`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Verify health:

```powershell
Invoke-RestMethod http://localhost:8000/health
```

### 4. Mobile & Web (`mobile/`)

```powershell
cd mobile
npm install
npx expo start --web
```
