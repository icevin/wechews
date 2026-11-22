# WeChews PWA — New Functionality & User Flows Specification

This document defines the simplified, modern **WeChews Web PWA** product specification, detailing what is removed, what is kept, and how the new authentication and room-sharing flows work.

---

## 1. Scope Changes vs. Original App

| Area | Original App (2021/2022) | New WeChews PWA |
| :--- | :--- | :--- |
| **Authentication** | Firebase Phone OTP + Facebook SDK + Account Creation (unique username, profile DB) | **Lightweight Email + Auth Token** (enter email → get/enter 6-character auth token → signed in; display name derived from email or editable on the spot) |
| **Accounts & Profiles** | Full `Profile` screen, Postgres `accounts` table, account deletion | **Removed** — lightweight session identity only (`email`, optional display name & fun food avatar stored in `localStorage` + session token) |
| **Friendships & Search** | `Search` screen, `Friends` list, friend requests/accepts/unfrends | **Removed** — anyone can join any room directly without adding friends first |
| **Notifications & Push** | `Notifications` tab, Postgres `notifications` table, FCM push | **Removed** — replaced with lightweight in-app toast alerts for room events |
| **Navigation** | 4-tab bottom bar (`Home`, `Search`, `Notifs`, `Profile`) | **Clean, focused flow** — no bottom tab bar clutter; top bar with user badge/sign-out and direct focus on Create / Join / Active Room |
| **Room Invites & Joining** | Send in-app friend invite or type 6-digit PIN | **3 Frictionless Join Methods**:<br>1. **Shareable Link** (`/join/123456` via Copy Link or native Web Share API)<br>2. **QR Code** (Host shows scannable QR code in lobby; Join screen includes an **in-browser QR camera scanner**, and native phone cameras also open the `/join/:code` link directly)<br>3. **Type 6-Digit Code** (PIN entry) |
| **Core Dining Session** | Lobby + Filters + Swipe Deck + Waiting + Top 3 Tiebreaker + Match + Map | **Preserved & Upgraded** — smooth drag/keyboard/button swipe deck, Leaflet OpenStreetMap (no API key), mock Yelp restaurant dataset, + optional **"Add Bot"** in lobby for solo testing |

---

## 2. End-to-End User Flows

### Flow A: Email + Auth Token Login

```mermaid
flowchart TD
  Start["User opens WeChews PWA\n(or /join/:code deep link)"] --> CheckAuth{"Valid auth session\nin localStorage?"}
  CheckAuth -- Yes --> HasRedirect{"Pending /join/:code?"}
  HasRedirect -- Yes --> AutoJoin["Auto-join Room :code"]
  HasRedirect -- No --> Home["Home Screen"]

  CheckAuth -- No --> LoginStep1["Step 1: Enter Email\n(+ optional Display Name)"]
  LoginStep1 --> RequestToken["POST /api/auth/request-token\nServer generates 6-char mock token\n(displayed in UI toast/banner since no SMTP)"]
  RequestToken --> LoginStep2["Step 2: Enter Auth Token\n(with 1-tap 'Auto-fill demo token' helper)"]
  LoginStep2 --> VerifyToken["POST /api/auth/verify-token\nReturns signed session token + user profile"]
  VerifyToken --> StoreSession["Persist session in localStorage\n& connect Socket.IO with token"]
  StoreSession --> HasRedirect
```

**Design Notes**:
- Because we don't require external email/SMTP API keys, requesting a token generates a real server-side 6-character token with expiry, returns a dev/demo preview hint in the UI (e.g., *"Demo mode: your auth token is `482910`"*), and verifies it through the real `POST /api/auth/verify-token` endpoint.
- If a real email provider (Resend, SendGrid, Postmark) is plugged in later, only the token delivery adapter changes—the entire auth flow stays identical.
- If the user arrived via a shared link or scanned QR code (`/join/123456`) while logged out, the app preserves the target room code through login and immediately joins them into the lobby once authenticated.

---

### Flow B: Creating, Sharing & Joining a Room

```mermaid
flowchart LR
  subgraph Host["Host Flow"]
    H1["Home: Click 'Create Room'"] --> H2["Lobby (/group/482910)"]
    H2 --> H3["Share Room Panel"]
    H3 --> S1["Copy / Share Link\nhttps://.../join/482910"]
    H3 --> S2["Show QR Code Modal\n(encodes /join/482910)"]
    H3 --> S3["Read / Copy 6-Digit Code\n482910"]
  end

  subgraph Guest["Guest Flow"]
    G1["Option 1: Opens shared link\n/join/482910"] --> Lobby["Joins Lobby (/group/482910)"]
    G2["Option 2: Scans QR with phone camera\nOR in-app QR Scanner"] --> Lobby
    G3["Option 3: Home -> 'Join Room'\n-> Types 6-digit code"] --> Lobby
  end
```

---

### Flow C: Group Dining Session (Lobby → Swipe → Match)

```mermaid
stateDiagram-v2
  [*] --> Lobby: Create or Join Room
  Lobby --> Lobby: Members join / Add Bot / Configure Filters / Submit Ready
  Lobby --> Round: Host clicks "Start Swiping" (room locks)
  Round --> Match: Any restaurant reaches Majority likes
  Round --> Waiting: Member finishes all cards
  Waiting --> Match: Another member triggers Majority match
  Waiting --> TopThree: All members finish (or Host clicks "See Results")
  TopThree --> Match: Host picks winner or clicks "Randomize"
  Match --> [*]: Exit Round -> Home
```

---

## 3. Screen-by-Screen Specification

### 1. Login (`/login`)
- **Visual**: WeChews branded coral-red/illustration splash header (`Icon_White.png` + `Login.png` backdrop).
- **Step 1 (Email)**: Email input (`you@example.com`), optional Display Name input (defaults to email prefix if left blank), and **Send Auth Token** button.
- **Step 2 (Token)**: 6-character token input, demo banner showing the generated mock token (with 1-click fill), **Verify & Sign In** button, and **Use a different email** back link.
- **Deep-link awareness**: If redirected from `/join/:code`, displays a banner: *"Sign in to join Room `123456`"*.

### 2. Home (`/`)
- **Top Bar**: WeChews logo on left; compact user pill on right (food avatar + display name + Sign Out button).
- **Hero**: "Let's Get Chews-ing" over the preserved WeChews background illustration.
- **Primary Actions**:
  - **Create Room** — creates a 6-digit room via Socket.IO and navigates to `/group/:code`.
  - **Join Room** — opens the Join modal/drawer with two tabs:
    - **Enter Code**: 6-digit PIN input with instant validation & Join button.
    - **Scan QR**: In-browser camera QR scanner (`html5-qrcode`) that reads either a full `/join/123456` URL or a raw 6-digit code, with graceful fallback if camera permission is denied.

### 3. Group Lobby (`/group/:code`)
- **Room Header & Share Card**:
  - Large 6-digit Room Code (`482 910`) with **Copy Code** button.
  - **Share Link** button (uses `navigator.share` on mobile, falls back to copying `window.location.origin + '/join/' + code` with toast confirmation).
  - **QR Code** button / inline card displaying a crisp scannable QR code (`qrcode.react`) encoding the full `/join/:code` URL.
- **Members List**:
  - Shows all connected members with food avatar, display name, Host crown badge, Ready checkmark badge, and (for host) Kick button.
  - **Add Bot Friend** button (host only) so a single user can test full multiplayer matching solo.
- **Filters Panel**:
  - **Everyone**: Select preferred cuisine categories from the 10 visual cuisine cards (`American`, `European`, `Latin American`, `Mediterranean`, `South Asian`, `Southeast Asian`, `Pacific Islander`, `East Asian`, `Middle Eastern`, `African`) and click **Submit Preferences**.
  - **Host-only settings**: Price tiers (`$`–`$$$$`), Distance radius slider (1–20 mi), Deck Size (5–20 cards), Majority threshold slider (`1` to `N` members), and Location (Browser Geolocation or preset city selector).
- **Footer Actions**:
  - Host: **Start Swiping** (enabled once ready, or can start anytime with at least 1 member).
  - All: **Leave Room** (with confirmation).

### 4. Swipe Round (`/round/:code`)
- **Header**: "Get chews-ing!", card progress (`Restaurant 3 / 10`), and **Leave** button.
- **Swipe Deck (`motion/react`)**:
  - Stacked 3-card deck using preserved `frontend/assets/cards/` cuisine artwork.
  - Drag left (`NOPE` red stamp) or right (`LIKE` green stamp) with spring physics and rotation.
  - Displays restaurant name, star rating sprite, review count, price, cuisines, distance + city, pickup/delivery tags, and Yelp link.
  - Accessible controls below deck: **Pass (`X`)** and **Like (`Heart`)** buttons + desktop keyboard shortcuts (`←` / `→`).
- **Reconnect support**: Tracks `lastCardId` on the server so refreshing the page resumes at the exact next card.

### 5. Waiting Room (`/loading/:code`)
- Shown when a user finishes all cards before everyone else (and no majority match has occurred yet).
- Displays `X / Y members finished` progress bar and animated waiting graphic.
- Host sees a **See Top 3 Now** button to skip waiting for remaining swipers.

### 6. Top 3 Tiebreaker (`/top3/:code`)
- Shown if no restaurant hit majority after swiping finishes.
- Displays the top 3 most-liked restaurants with like counts, star ratings, and cuisine art.
- **Host Controls**: Tap any of the 3 cards to highlight it, or click **Randomize** (animated roulette selection), then click **Lock In Winner**.
- **Guest View**: Sees the Top 3 and waits for the host's selection (transitions automatically to Match when chosen).

### 7. Match Celebration (`/match/:code`)
- Header: **"WeChews you!"** with heart celebration animation.
- **Match Card**: Winner details with preserved `matchcard/` artwork.
- **Interactive Map**: `react-leaflet` map centered on the restaurant's coordinates with a custom pin (OpenStreetMap / CartoDB tiles — zero API key).
- **Actions**: **Open on Yelp** (external link), **Call** (`tel:` link), and **Exit Round** (returns to Home).

---

## 4. Technical & PWA Requirements

- **Installable PWA**: Valid `manifest.webmanifest` (`display: standalone`, `theme_color: #F15763`, 192px & 512px icons from `Icon_White.png`), Workbox service worker via `vite-plugin-pwa` for fast asset caching and offline shell.
- **Cross-Platform Responsive**:
  - Mobile (`< 640px`): Full-bleed native-app feel with `100dvh` layout and `env(safe-area-inset-*)` padding.
  - Desktop (`>= 640px`): Centered mobile-proportioned card container (`max-w-md` / `max-w-lg`) with a subtle branded backdrop so swipe cards and QR modals look crisp on wide monitors.
- **Zero External Keys**: All restaurant data, auth tokens, and map tiles work out of the box with no `.env` secrets required.
