# Deploying pongugames

## Live (deployed 2026-12-15)
- Website: https://pongugames.victor-yang.workers.dev (Cloudflare Workers static assets, built from `main`; build command bakes in `VITE_SERVER_URL`, deploy command is `npx wrangler deploy --name pongugames --assets packages/web/dist --compatibility-date 2026-12-01`; preview builds are off)
- Server: https://pongugames-server.onrender.com (Render free web service from `render.yaml`, `ALLOWED_ORIGINS` = the website URL)
- Pushing to `main` redeploys both.

The steps below are how it was set up (Pages works too).

## Game server (Render)
1. Push this repo to GitHub (`hongtayvy/pongu-games`).
2. Render -> New -> Blueprint -> pick the repo (reads `render.yaml`).
3. Set `ALLOWED_ORIGINS` to the site URL from the next step (comma-separate more than one).
4. Check `https://<service>.onrender.com/health` returns `ok`.

The free tier sleeps when idle, so the first join after a quiet spell is slow. Rooms live in memory: a restart or deploy drops them. More than one instance would need Redis for room state; Cloudflare Durable Objects (one per room) is the leaner alternative, later.

## Website (Cloudflare Pages)
- Build command: `npm ci && npm run build -w @pongu/web`
- Output directory: `packages/web/dist`
- Env var: `VITE_SERVER_URL=https://<service>.onrender.com`
- Optional: `VITE_SUPER_FLAWED_URL`, `VITE_LETTER_DROP_URL` (default to superflawed.com and letter-drop.com).

## Why HTTPS matters
Voice chat needs the microphone, which phones only allow on HTTPS. Both Render and Pages give HTTPS by default. For local phone tests over Wi-Fi, use ngrok or a local certificate.
