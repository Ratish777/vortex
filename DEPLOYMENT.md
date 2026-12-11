# Vortex Deployment Guide (Phase 8)

## 1. Database & Storage
1. **MongoDB Atlas (Free M0):** Create a cluster, copy the `MONGODB_URI`, and create the Vector Search index on `chunks_{embed_key}`:
   ```powershell
   cd c:\vortex\vortex1.0.1\backend
   .\.venv\Scripts\python.exe -m app.scripts.ensure_atlas_indexes
   ```
2. **Cloudflare R2 (`FILE_STORE=s3`):** Create a bucket and set `S3_ENDPOINT`, `S3_BUCKET`, `S3_KEY`, `S3_SECRET`.
3. **Demo Desk:** Seed a reproducible Demo Desk for live demos:
   ```powershell
   .\.venv\Scripts\python.exe -m app.scripts.seed_demo_desk --user-id <YOUR_FIREBASE_UID>
   ```
4. **Scheduled Backups (`F14`):** Run via Windows Task Scheduler or cron:
   ```powershell
   .\.venv\Scripts\python.exe -m app.services.backup
   ```

## 2. Backend API + Worker (Render or Cloud Run)
- **Render:** Connect the repo and deploy using [render.yaml](render.yaml) (launches `vortex-api` with `EMBEDDED_WORKER=false` and `vortex-worker` running `python -m app.jobs.worker` from `backend/Dockerfile`).
- **Google Cloud Run (two services from one image):**
  ```powershell
  docker build -t vortex-backend ./backend
  # Service 1 (API): uvicorn app.main:app --host 0.0.0.0 --port 8080 (EMBEDDED_WORKER=false)
  # Service 2 (Worker): python -m app.jobs.worker
  ```
- Warm the API before demos by hitting `GET https://<your-api-url>/health`.

## 3. Web App (Vercel / Netlify)
Set `EXPO_PUBLIC_API_URL=https://<your-api-url>` and `EXPO_PUBLIC_FIREBASE_*` in `mobile/.env` or your host's environment variables, then deploy `mobile/`:
```powershell
cd c:\vortex\vortex1.0.1\mobile
npx expo export -p web
```
Both `vercel.json` and `netlify.toml` configure SPA fallback to `index.html`.

## 4. Android Shareable APK (EAS Preview)
Ensure `EXPO_PUBLIC_API_URL` points to your HTTPS backend URL, then run:
```powershell
cd c:\vortex\vortex1.0.1\mobile
eas build -p android --profile preview
```
Download the generated `.apk` link and install it on a physical Android phone.
