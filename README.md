# Crypto Tracker Pro

A real-time cryptocurrency tracking application built with **Node.js, Express, Socket.io, React, and Tailwind CSS**. The live UI is JavaScript/JSX (`frontend/src/main.jsx` → `AppRouter` → `App.jsx`). TypeScript is used for routing, auth screens, and a few supporting modules.

## Features

- Live prices for 22 tracked coins over Socket.io, with a REST fallback
- Portfolio holdings, transactions, performance charts, and CSV/PDF export
- Localized language, currency, timezone, news region, and theme settings
- Crypto news from NewsData.io, with a clearly labeled mock fallback
- Firebase authentication for the dashboard

## Project Structure

```plaintext
crypto-tracker/
├── api/
│   ├── index.js              # Express API + Socket.io server (port 4000)
│   ├── routes/               # /api/auth, /api/users, /api/crypto, /api/news, /api/currency
│   └── services/             # Cached CoinGecko, news, and currency services
├── frontend/
│   ├── src/
│   │   ├── main.jsx          # Live entrypoint
│   │   ├── App.jsx           # Dashboard
│   │   ├── AppRouter.tsx     # Login, register, forgot-password, dashboard routes
│   │   └── components/       # Live UI is the .jsx files; leftover .tsx twins were removed
│   ├── public/locales/       # i18n JSON
│   ├── vite.config.js
│   └── package.json
├── .env.example              # Backend environment template
├── frontend/.env.example     # Frontend VITE_* template
├── vercel.json               # SPA hosting for the Vite frontend
└── package.json
```

## JavaScript vs TypeScript

The running app is primarily JavaScript:

- Vite loads `frontend/index.html` → `/src/main.jsx`
- Dashboard components resolve to `.jsx` (`App.jsx`, `Header.jsx`, `CryptoCard.jsx`, and so on)
- TypeScript remains for `AppRouter.tsx`, auth pages, Firebase client setup, and shared types

This is not a completed TypeScript migration. `tsc` is used as a type-check step before `vite build`.

## Installation

### Prerequisites

- Node.js (v18+) and npm

### Clone the repository

```sh
git clone https://github.com/seager21/crypto-tracker.git
cd crypto-tracker
```

### Install dependencies

```sh
npm run install-all
```

### Environment variables

Copy the example files:

```sh
cp .env.example .env
cp frontend/.env.example frontend/.env
```

Backend (`.env`):

- `PORT=4000`
- `CORS_ORIGINS` / `FRONTEND_URL` for the browser origin allowlist
- `COINGECKO_API_URL` (defaults to `https://api.coingecko.com/api/v3` if unset)
- `NEWSDATA_API_KEY` and `USE_MOCK_NEWS`
- Firebase **Admin** credentials (`FIREBASE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS`)

Frontend (`frontend/.env`):

- `VITE_API_URL` — backend origin with no trailing slash and no `/api` suffix. Leave empty in local development so the Vite proxy can forward `/api` and `/socket.io`.
- `VITE_FIREBASE_*` — Firebase **client** config. These are separate from backend `FIREBASE_*` Admin credentials.

Never commit `.env` files, service-account JSON, or API keys.

## Running locally

```sh
# terminal 1 — API + Socket.io on http://localhost:4000
npm start

# terminal 2 — Vite app on http://localhost:3000
cd frontend && npm run dev
```

`start.bat` uses the same ports: backend `4000`, frontend `3000`.

Leave `VITE_API_URL` empty in local development. The Vite proxy forwards `/api` and `/socket.io` to `http://localhost:4000` without stripping the `/api` prefix.

## API usage

### GET `/api/health`

```sh
curl http://localhost:4000/api/health
```

### GET `/api/crypto`

Fetches cached prices for the tracked coins.

```sh
curl http://localhost:4000/api/crypto
```

### GET `/api/news`

```sh
curl "http://localhost:4000/api/news?limit=10&language=en&region=global"
```

## WebSocket integration

Clients connect to the backend origin and receive `cryptoData` updates from one shared server poll while at least one client is connected:

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:4000');
socket.on('cryptoData', (data) => {
  console.log('Updated prices:', data);
});
```

## Deployment

This repository is the intended replacement for the current public demo host. Do **not** overwrite a live production deployment until the owner explicitly switches the Vercel project to this repo.

Socket.io needs a persistent HTTP server. Vercel serverless functions cannot keep Socket.io connections open, so the Express + Socket.io backend should **not** be deployed as Vercel serverless.

### Recommended split

1. **Backend (Express + Socket.io):** host on a persistent Node process such as Railway, Render, or Fly.io.
   - Start command: `npm start` (runs `node api/index.js` on port `4000` unless `PORT` is set).
   - Set backend environment variables from `.env.example` (`COINGECKO_*`, `NEWSDATA_API_KEY`, `CORS_ORIGINS`, Firebase Admin credentials, and so on). Never commit `.env` files or service-account JSON.
2. **Frontend (Vite SPA):** host `frontend/` on Vercel or Netlify.
   - If the Vercel project root is the repository root, the root `vercel.json` builds `frontend/` and serves `frontend/dist` with SPA rewrites.
   - If the Vercel project root is `frontend/`, `frontend/vercel.json` provides the SPA rewrite to `index.html`.
   - Set `VITE_API_URL` to the backend origin, for example `https://crypto-tracker-api.example.com` (no trailing slash and no `/api` suffix).
   - Also set the `VITE_FIREBASE_*` client variables.
   - Add the deployed frontend origin to backend `CORS_ORIGINS`.

### Local development

```sh
# terminal 1 — API + Socket.io
npm start

# terminal 2 — Vite app on http://localhost:3000
cd frontend && npm run dev
```

Leave `VITE_API_URL` empty in local development. The Vite proxy forwards `/api` and `/socket.io` to `http://localhost:4000` without stripping the `/api` prefix.

## QA scripts

```sh
# install both packages
npm ci
npm ci --prefix frontend

# locale JSON
npm run validate-locales

# lint
npm run lint
npm --prefix frontend run lint

# type-check (`check-types` and `type-check` are aliases)
npm --prefix frontend run check-types
npm --prefix frontend run type-check

# automated tests (Vitest + React Testing Library)
npm test

# production frontend build
npm --prefix frontend run build
```

GitHub Actions runs the same checks on pull requests and pushes to `main` via `.github/workflows/qa.yml`.

## License

ISC License. See [LICENSE](LICENSE). The root `package.json` declares `"license": "ISC"`.
