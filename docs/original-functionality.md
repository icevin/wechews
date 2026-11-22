# WeChews — Original Application Documentation (2021–2022 Reference)

This document catalogs the full feature set, architecture, screens, APIs, and real-time protocol of the original **WeChews** (`chicken_tinder`) React Native application as a reference during the PWA port.

---

## 1. High-Level Architecture

- **Frontend**: React Native `0.64.0`, React `16.13.1` (class components), Redux `4.0.5`, React Navigation `v4/v5`, `socket.io-client` `2.3.0`, `@react-native-firebase/auth`, `react-native-fbsdk`, `react-native-deck-swiper`, `react-native-maps` (Google Maps), `react-native-geolocation-service`, `react-native-push-notification`, `@react-native-async-storage/async-storage`.
- **Backend**: Node.js (`17.x`), Express `4.17.1`, Socket.IO `2.4.1` + `socketio-auth`, PostgreSQL via Sequelize `6.3.5`, Redis + RedisJSON + `redis-lock` (session state), Firebase Admin `9.4.2`, Yelp Fusion API v3, SmartyStreets SDK.
- **Brand Identity**:
  - Primary Color: `#F15763` (Coral Red)
  - Accent Beige: `#F9E2C2`
  - Grays: `#9F9F9F`, `#6A6A6A`
  - Fonts: `CircularStd` (`Book`, `Medium`, `Bold`, `Black`)
  - Assets: 60+ custom food/cuisine illustrations (`cards/`, `images/`, `matchcard/`), star rating sprites (`0`–`5` in `0.5` increments), logos (`Icon_White.png`, `Icon_Transparent.png`), and full-screen backgrounds (`Home`, `Home_Blur`, `Login`, `Gradient`, `Loading`, `Disconnect`).

---

## 2. Original Screens & Navigation

Navigation was handled via a single `createStackNavigator` in `App.js` with a custom floating bottom `TabBar` (`frontend/Nav.js`) rendered on the 4 main tabs (`Home`, `Search`, `Notifications`, `Profile`).

| Screen | File | Purpose |
| :--- | :--- | :--- |
| **Login** | `frontend/screens/Login.js` | Splash screen with **Login with Phone** (Firebase Phone Auth) and **Login with Facebook** (`react-native-fbsdk`). |
| **PhoneAuth** | `frontend/screens/PhoneAuth.js` | Phone number entry + 6-digit SMS OTP verification code input via Firebase Auth. |
| **CreateAccount** | `frontend/screens/CreateAccount.js` | Onboarding for new users: set display name, unique username, and pick a food-illustration avatar (`ChoosePic`). Registers FCM push token. |
| **UserInfo** | `frontend/screens/UserInfo.js` | Headless bootstrapper that hydrates user profile, friends, notifications, and Socket.IO connection on app launch. |
| **Home** | `frontend/screens/Home.js` | Main landing tab ("Let's Get Chews-ing") with **Create Group** and **Join Group** (6-digit PIN modal) buttons. |
| **Search** | `frontend/screens/Search.js` | Debounced search bar to find users by username/name and send, accept, or remove friend requests. |
| **Notifications** | `frontend/screens/Notifications.js` | Two-tab feed (Activity & Requests) displaying friend requests, accepted requests, and clickable room invites; supports multi-select deletion. |
| **Profile** | `frontend/screens/Profile.js` | Displays avatar, name, username, and embedded `Friends.js` list; allows inline editing of profile/avatar, logout, and account deletion. |
| **Friends** | `frontend/screens/Friends.js` | Sub-view inside Profile listing confirmed friends with option to unfriend. |
| **Group** | `frontend/screens/Group.js` | Multiplayer room lobby: shows 6-digit room code (tap to copy), member list with ready/host badges, host **Kick** action, **Invite Friends** modal, embedded `Filter.js` selector, and **Start** button. |
| **Filter** | `frontend/screens/Filter.js` | Group filter configuration: 10 cuisine category cards (`American`, `European`, `Latin American`, `Mediterranean`, `South Asian`, `Southeast Asian`, `Pacific Islander`, `East Asian`, `Middle Eastern`, `African`), plus host-only modals for **Location & Radius**, **Price (`$`–`$$$$`)**, **Time**, **Deck Size**, and **Majority Threshold**. |
| **Round** | `frontend/screens/Round.js` | Tinder-style swipe deck (`react-native-deck-swiper`) displaying `RoundCard`s (restaurant name, star rating, review count, price, top 2 cuisines, distance + city, pickup/delivery/reservation tags, Yelp link) with Pass (`X`) and Like (`Heart`) buttons, card counter (`Restaurant i/N`), and Leave modal. |
| **Loading** | `frontend/screens/Loading.js` | Waiting screen after a user finishes swiping; shows `X/Y members finished` progress bar. Host can click **Continue** to force-advance to Top 3 early. |
| **TopThree** | `frontend/screens/TopThree.js` | Tiebreaker screen shown when all members finish without reaching majority. Displays up to 3 top-liked restaurants with like counts. Host can tap a card or hit **Randomize**, then confirm to trigger Match. |
| **Match** | `frontend/screens/Match.js` | Winner screen ("WeChews you!") showing `MatchCard`, embedded Google Map (`react-native-maps`) with marker, **Open on Yelp** button, **Call** button (`tel:`), and **Exit Round**. |
| **Disconnect** | `frontend/screens/Disconnect.js` | Full-screen fallback image shown on unexpected socket disconnect. |

---

## 3. Original Real-Time Room Protocol (`backend/socketEvents.js`)

Sessions were stored as JSON documents in Redis (`RedisJSON`) keyed by a random 6-digit numeric room code, synchronized with `redis-lock`.

### Session Object Shape
```json
{
  "code": 123456,
  "host": "uid_host",
  "open": true,
  "majority": 2,
  "filters": { "categories": "italian,mexican", "price": "1,2", "radius": 8800, "limit": 10, "latitude": 37.5, "longitude": -122.0 },
  "members": {
    "uid_host": { "name": "Alex", "username": "alex", "photo": "Pizza", "filters": true, "connected": true, "card": "res_id" }
  },
  "restaurants": { "res_id_1": 1, "res_id_2": 0 },
  "resInfo": [ /* Yelp business objects */ ],
  "finished": ["uid_host"],
  "top3": { "choices": ["res_1", "res_2", "res_3"], "likes": [2, 1, 1] },
  "match": "res_id_1"
}
```

### Socket Events
- **Client → Server**:
  - `create` — Generate unique 6-digit code, store session in Redis, join socket room, emit `update`.
  - `join` — Validate room exists and `session.open === true`, add member, broadcast `update`.
  - `invite` — Create a persistent `invite` notification in Postgres and send FCM push notification.
  - `submit` — Append member's selected cuisine categories to session filters, mark member `filters: true`, broadcast `update`.
  - `start` — Host triggers Yelp `/businesses/search`. If 0 results, emit `reselect`. Otherwise lock room (`open = false`), store `resInfo`, initialize vote counts to `0`, broadcast `start`.
  - `like` — Increment `restaurants[resId]`. If count `>= session.majority`, set `session.match` and broadcast `match`. Otherwise save `members[uid].card = resId`.
  - `dislike` — Save `members[uid].card = resId` for reconnect resume.
  - `finished` — Append `uid` to `session.finished`. If all members finished, compute `getTop3(restaurants)`; if >1 choice broadcast `top 3`, else broadcast `match`.
  - `to top 3` — Host force-computes `getTop3` from current likes and broadcasts `top 3` (or `match` if only 1).
  - `choose` — Host selects winning index from `top3.choices`, sets `session.match`, broadcasts `choose`.
  - `kick` / `kick leave` — Host removes a member from `session.members`; kicked client leaves room and returns to `Home`.
  - `leave` — Remove member; delete room if empty; reassign `host` if host left; recalculate `majority` or trigger `top 3` if remaining members all finished.
  - `reconnection` — Re-emit full `session` via `reconnect` so client resumes exact screen (`Group`, `Round` at last card, `Loading`, `TopThree`, or `Match`).

---

## 4. Original REST API & Database Models (`backend/`)

- **PostgreSQL Tables (`backend/models.js`)**:
  - `accounts` (`uid`, `name`, `username`, `email`, `phone_number`, `photo`)
  - `friends` (`main_uid`, `friend_uid`, `status`: `pending` | `requested` | `friends`)
  - `notifications` (`id`, `receiver_uid`, `sender_uid`, `type`: `pending` | `accepted` | `invite`, `content`, `read`)
  - Postgres `NOTIFY/LISTEN` trigger on `notifications` insert to trigger FCM push notifications (`backend/pushNotif.js`).
- **REST Endpoints (`backend/server.js`)**:
  - `/accounts`, `/accounts/search`, `/username`, `/phone_number`, `/email`
  - `/friendships` (`GET`, `POST`, `PUT`, `DELETE`)
  - `/notifications`, `/delete_many_notifications`, `/notifications/token`
