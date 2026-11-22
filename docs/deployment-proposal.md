# WeChews Deployment Proposal: Vercel + Google Firebase (Zero-Cost Freemium)

## Goal
Deploy **WeChews** as a live, cross-platform Web PWA that is:
- **Zero (or near-zero) monthly cost** on permanent free tiers
- **Zero server maintenance** (no Node.js dyno sleep/wakeups, no Docker/VM patching, no Redis/Postgres hosting)
- **Secure by default** (real email verification + database security rules)
- **Simple to operate** for personal / friends-and-family scale

---

## Recommended Architecture: Vercel + Firebase (Serverless — No Backend Server Needed!)

The cleanest way to pair **Vercel + Google Firebase** for WeChews is to let **Firebase replace the Express + Socket.IO server entirely**:

```mermaid
flowchart LR
  subgraph Vercel["Vercel (Hobby — Free)"]
    PWA["WeChews React + Vite PWA\n(Global CDN + Automatic HTTPS\n+ Instant GitHub Deploys)"]
  end

  subgraph Firebase["Google Firebase (Spark Plan — Free)"]
    Auth["Firebase Authentication\n(Email Link / Passwordless Sign-In)"]
    FS["Cloud Firestore\n(Real-time rooms collection\nvia onSnapshot listeners)"]
    Rules["Firestore Security Rules\n(Auth-gated room read/write)"]
  end

  PWA <--> Auth
  PWA <--> FS
  Rules -.-> FS
```

### Why This Works So Well for WeChews
1. **Real-Time Multiplayer Without Socket.IO**: Firestore's `onSnapshot(doc(db, 'rooms', code), ...)` pushes live member joins, swiping progress bars, and host "See Results" transitions to every phone/laptop in `< 200ms`—with built-in offline caching and auto-reconnection.
2. **Real Email + Token Auth Out of the Box**: Firebase Auth's **Email Link (Passwordless)** sign-in handles sending the sign-in email, token verification, and JWT session persistence automatically with **no SMTP server or Resend/SendGrid account required**.
3. **Zero Cold Starts or Sleeping Servers**: Unlike free PaaS Node hosts (Render/Railway free tiers spin down after 15 min of inactivity, causing 30–60s delays), Vercel's static CDN + Firebase's managed infrastructure are **always instant**.
4. **No Blaze (Credit Card) Plan Needed**: Because the client talks directly to Firebase Auth + Firestore (and mock restaurant data lives client-side or in a static JSON file), you don't need Cloud Functions—meaning you stay 100% on the **Firebase Spark (Free, no credit card)** plan!

---

## Cost & Free-Tier Headroom

| Service | Plan | Free Tier Limits | WeChews Usage (Friends & Family) | Monthly Cost |
| :--- | :--- | :--- | :--- | :--- |
| **Vercel** | Hobby (Free) | 100 GB bandwidth/mo, automatic SSL, custom domain, GitHub CI/CD | ~1–2 GB/mo | **$0** |
| **Firebase Auth** | Spark (Free) | 50,000 MAUs (Email Link sign-in included) | < 100 users/mo | **$0** |
| **Cloud Firestore** | Spark (Free) | 1 GiB storage, 50,000 reads/day, 20,000 writes/day | ~500 reads & ~300 writes per dinner session (~50+ sessions/day free!) | **$0** |
| **Leaflet / CartoDB Maps** | Free | Public OSM/Carto tile layer (no API key) | Standard attribution | **$0** |
| **Total** | | | | **$0 / month** |

> [!TIP]
> **Optional Upgrade Later (Real Restaurant Data)**: If you ever want live Yelp/Google Places results instead of the mock dataset, add a single **Vercel Serverless Function** (`api/restaurants.ts`) on Vercel Hobby (100k invocations/month free) to keep your Yelp/Google Places API key secret on the server—still **$0/month** and still no Firebase Blaze plan required!

---

## Security Design (Low Maintenance, Secure by Default)

1. **Authentication**:
   - Enable **Email/Password → Email Link (passwordless sign-in)** in Firebase Console.
   - Add your Vercel domain (e.g., `wechews.vercel.app`) to Firebase Auth's **Authorized Domains**.
2. **Firestore Data Model & Security Rules**:
   - Store each room at `/rooms/{code}` (6-digit code) with a `members` map, `votes` map, `phase`, `hostId`, and `expiresAt` timestamp.
   - Lock down Firestore with strict rules:
     - Only authenticated users (`request.auth != null`) can read/create/update a room.
     - Users cannot list all rooms (`allow list: if false;`) — you must know the 6-digit code (`allow get: if request.auth != null;`).
     - Only the `hostId` can transition `phase` (`lobby` → `round` → `top3` / `match`) or kick members.
     - Members can only update their own entry in `members[request.auth.uid]` and increment votes during `phase == 'round'`.
3. **Automatic Cleanup (Zero Maintenance)**:
   - Enable Firestore's native **TTL policy** on the `expiresAt` field (e.g., 24 hours after room creation) so old rooms delete themselves automatically and storage stays near 0 MB forever.

---

## Alternative Comparison

| Approach | Monthly Cost | Maintenance | Real-Time | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Vercel + Firebase (Auth + Firestore)** *(Recommended)* | **$0** | Near zero | Instant (`onSnapshot`) | No backend server to manage; no cold starts; real email auth built-in. Requires swapping `roomClient.ts` to Firestore SDK (~150 lines). |
| **Vercel + Render/Fly.io (Keep Current Express/Socket.IO)** | **$0** (Render free) or ~$5/mo | Low–Medium | Instant (Socket.IO) | Zero code changes needed, *but* Render free tier sleeps after 15 min (30–50s wake-up lag) and in-memory rooms reset on restart. |
| **Firebase Hosting + Firebase (All-in-One)** | **$0** | Near zero | Instant | Same as Vercel + Firebase, just using Firebase Hosting instead of Vercel (slightly simpler single-dashboard billing, though Vercel has nicer preview deploys). |

---

## Step-by-Step Migration Path to Go Live (When Ready)

1. **Create a Firebase Project** (Spark free plan) → Enable **Authentication (Email Link)** and **Cloud Firestore**.
2. **Swap `client/src/services/api.ts` & `roomClient.ts`** (~150 lines):
   - Replace mock `/api/auth/*` calls with `firebase/auth` (`sendSignInLinkToEmail` / `signInWithEmailLink`).
   - Replace `/api/rooms/*` + Socket.IO with `firebase/firestore` (`setDoc`, `updateDoc`, `runTransaction`, `onSnapshot`).
   - Move `mockRestaurants.ts` into `client/src/data/` (or a Vercel `/api/restaurants` function if plugging in Yelp/Google Places later).
3. **Deploy `client/` to Vercel**:
   - Connect the `icevin/wechews` GitHub repo in Vercel, set Root Directory to `client`, add `VITE_FIREBASE_*` env vars, and deploy.
4. **Apply Firestore Security Rules & 24h TTL** in Firebase Console.
