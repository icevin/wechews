# WeChews

**WeChews** is a cross-platform Progressive Web App (PWA) that helps friends and family decide where to eat together—Tinder-style swiping on nearby restaurants with real-time group matching and Top 3 tiebreakers.

Ported from the original 2021–2022 React Native application to a modern TypeScript web stack with zero external API keys required.

## Tech Stack
- **Frontend PWA (`client/`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Motion (swipe deck physics), Zustand, React Router v7, `vite-plugin-pwa`, Leaflet (`react-leaflet` + OpenStreetMap), `qrcode.react`, `html5-qrcode`, `lucide-react`
- **Backend (`server/`)**: Node.js, TypeScript, Express 5, Socket.IO v4, in-memory session & token auth stores, 40+ mock restaurants, optional lobby bot simulator
- **Shared (`shared/`)**: Shared TypeScript types for REST & Socket.IO contracts

## Quick Start

```bash
npm install
npm run dev
```

- Frontend PWA dev server: `http://localhost:5173`
- Backend API & Socket.IO server: `http://localhost:5000`

### Production Build & Run

```bash
npm run build
npm start
```

### Tests & Typecheck

```bash
npm run typecheck
npm test
```

## Deploying to Vercel + Firebase ($0/mo)

1. **Firebase Console** (Spark free plan):
   - Create a project → enable **Authentication → Sign-in method → Email/Password → Email link (passwordless sign-in)**.
   - Enable **Cloud Firestore** → paste [`firestore.rules`](./firestore.rules) into the Rules tab (and optionally enable a 24h TTL policy on `rooms.expiresAt`).
   - Register a Web App in Project Settings and copy the 6 `VITE_FIREBASE_*` values (see [`client/.env.example`](./client/.env.example)).
2. **Vercel** (Hobby free plan):
   - Import this GitHub repository (Vercel auto-detects [`vercel.json`](./vercel.json)).
   - Add the 6 `VITE_FIREBASE_*` environment variables and click **Deploy**.
   - Add your Vercel domain (e.g., `wechews.vercel.app`) to **Firebase Auth → Settings → Authorized domains**.

### Free Testing / Staging Deployment on Vercel
- Push to the `staging` branch to automatically trigger a separate **Vercel Preview Deployment** (`wechews-git-staging-<handle>.vercel.app`) at $0/month.
- In **Vercel → Project Settings → Environment Variables**:
  - **Production (`master`)**: Keep `VITE_USE_MOCK_RESTAURANTS` unset (or `false`) — strictly uses real OpenStreetMap restaurants and hides bots.
  - **Preview (`staging` / PR branches)**: Optionally set `VITE_USE_MOCK_RESTAURANTS=true` (scoped to **Preview** only) to enable mock restaurants, bots, and a top `TEST ENVIRONMENT` banner.
- Remember to add the `staging` preview domain under **Firebase Auth → Settings → Authorized domains**.

## Documentation
- [Original App Functionality (2021–2022 Reference)](./docs/original-functionality.md)
- [New PWA Functionality & User Flows](./docs/new-functionality.md)
- [Vercel + Firebase Deployment Proposal](./docs/deployment-proposal.md)
