# Relay — Live Communications & Notification Center

An original React 19.3.1 + TypeScript + Vite portfolio project inspired by communications delivery platforms. The previous simulation remains available; this edition also integrates real Firebase Cloud Messaging (FCM) web push, a durable server-side in-app inbox and foreground notification toasts.

## What works

- Enable browser notifications with explicit permission. Register an FCM web token against a private browser installation key.
- Send actual FCM data-only messages from the **Live notifications** panel using the Firebase Admin SDK on a local Node server. Three real-estate scenarios are included.
- Receive a foreground push via Firebase's `onMessage` callback. New in-app notifications appear in the feed and as a dismissible, auto-expiring toast.
- Receive background/closed-tab push via a bundled service worker. The worker displays a native system notification; clicking it opens or focuses Relay.
- Recover missed notifications in the feed when Relay loads or becomes visible. Server history is also polled every five seconds while visible. A notification never needs FCM to succeed for the in-app record to exist.
- Deduplicate the same event across push and REST reconciliation. Persist previously loaded in-app events, read state and dismissed banners in local storage.
- Respect the topic's Push and In-app preferences at send time. A real email provider is deliberately not integrated.
- Retain the isolated original **Event simulator** (fake delivery decisions; never sends FCM).

## 1. Install and configure

Prerequisite: Node.js 24+, a Firebase project, Chrome/Edge or another supported browser, and a Google credential with permission to send FCM messages for that project.

```bash
npm ci
cp .env.example .env.local
```

### Firebase Console

1. Open https://console.firebase.google.com/ and create or select a Firebase project.
2. Open **Project settings > General > Your apps**, register a Web app (the `</>` icon), and copy the Web SDK configuration values into `.env.local`. No Firebase Hosting or Firestore setup is required for this local demo.
3. Open **Project settings > Cloud Messaging > Web Push certificates** and generate a key pair if needed. Copy the **public** key into `VITE_FIREBASE_VAPID_KEY`.
4. Check that the Firebase Cloud Messaging API (HTTP v1) is enabled for the same project. Some older projects may also need the FCM Registration API enabled.
5. Authorize your local backend with Google Application Default Credentials (ADC). If you are using a service-account key for local testing, create it in **Project settings > Service accounts > Generate new private key** only if permitted by your organization. Store it outside this repository. The service account must have permission to send FCM messages to this Firebase project. Alternatively use appropriate Google Cloud CLI ADC with the correct IAM permissions.

On macOS/Linux, point ADC to a local service-account file in the backend terminal:

```bash
export GOOGLE_APPLICATION_CREDENTIALS="$HOME/.config/relay/firebase-service-account.json"
```

Windows PowerShell:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\to\firebase-service-account.json"
```

Never put the Admin SDK credential or private VAPID key into VITE_* variables, browser code, screenshots, GitHub, or the ZIP. VITE_* values are bundled into public client code. The Firebase web app config and **public** VAPID key are intentionally client-side.

Example `.env.local` (replace every placeholder with your own Firebase Web app configuration):

```dotenv
VITE_FIREBASE_API_KEY=your-web-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id
VITE_FIREBASE_VAPID_KEY=your-public-vapid-key
```

The Firebase project ID must match the backend's credential project (or the project it is authorized to send to).

### Run

Terminal 1 (with ADC environment variable set):

```bash
npm run server
```

Terminal 2:

```bash
npm run dev
```

Visit **http://127.0.0.1:5173** (or localhost:5173). Stick with one origin; permissions, service workers, local storage and tokens are origin-specific. The API runs on 127.0.0.1:8787. Vite proxies /api to it. Use the default port; this demo's local origin checks intentionally reject arbitrary origins. Restart both processes when changing Firebase configuration.

The sim-only app still runs without Firebase configuration; the Live panel will explain that setup is missing.

## 2. Test live delivery

### Foreground
1. Click **Enable browser push** in the Live notifications panel.
2. Allow notifications in the browser's prompt. If denied, reset the site's notification permission in browser settings; Relay never prompts on load.
3. Click **Send messages**. With both In-app and Push enabled you should see a new live feed row and a toast. The status indicates that FCM accepted the push; acceptance alone is not proof of device delivery.
4. Wait several seconds: the REST fallback should not add another row or toast for the same ID.
5. Mark the live notification as read. Refresh and confirm the live read state persists.

### Background and reopening
1. Expand **Test delivery while Relay is closed** and copy the command shown there. Keep the local API and Vite running.
2. Close the Relay tab or navigate to another page. In a terminal inside the project, run the copied command:
   `npm run send -- <installation-key> 1`
   (0 = property update, 1 = message, 2 = account alert.)
3. A browser that supports background push should show the OS-level notification. Clicking it opens Relay, or manually navigate back to Relay.
4. The newly recovered entry appears in the feed and a toast announces it. If the browser or OS drops the push, the durable inbox still recovers the event.
5. Turn off Push but keep In-app enabled, then repeat the send. No system push is sent; the in-app inbox still updates on the visible polling interval or next opening.

Do not share your installation key; it grants access to that installation's demo inbox and send API. The server stores registration tokens privately. The CLI and app are designed for a single local operator testing their own browser.

## 3. Architecture

```text
Relay UI / local CLI
       |
 POST /api/send
       |
  Local Node API --- preferences + installation token
       |
  persist inbox event first (atomic disk replacement)
       |
  Firebase Admin SDK -> FCM data-only event
       |                          |
       |                  browser service worker
       |                  (background OS notification)
       |
  React onMessage (foreground)
       |
  deduplication <------ GET /api/inbox (load, focus, visible polling)
       |
  useReducer -> live notification feed + toast
       |
  localStorage view cache (read + dismissed state)
```

This uses a server-side inbox rather than pretending FCM is a durable notification history API. The event ID is generated once on the server, included in the data payload, and reused in the history response. Firebase sends a data-only payload so the custom worker does not duplicate an automatic notification.

The routing decision is made when the message is sent. In-app history survives push delivery failures. When In-app is disabled, the server does not persist the event in the inbox; when Push is disabled, it does not call FCM. The live transport never creates fake entries in the original simulator's delivery log.

### Project structure

- `server/index.mjs`: local HTTP API, registration, preference sync, disk inbox, Admin SDK send.
- `server/send.mjs`: trusted CLI sender for closed-tab tests.
- `src/firebase/config.ts`: public Firebase config from Vite env.
- `src/firebase/client.ts`: permission, service worker registration, token and foreground listener.
- `src/firebase/sw.ts`: bundled modular Firebase worker and background OS notification handling.
- `src/firebase/api.ts`: typed client API and installation identity.
- `src/firebase/useLiveNotifications.ts`: lifecycle, push subscription, inbox reconciliation, deduplication, toasts, registration and sending.
- `src/domain/live.ts`: validated wire payloads and cached live history.
- `src/domain/notifications.ts`: pure reducer, including live merge action.
- `src/components/LivePanel.tsx`: connection/send controls and toast stack.
- `vite.sw.config.ts`: creates the self-contained worker in public/ before dev or build.
- `tests/`: unit and local API integration tests.

## 4. Verification

```bash
npm test
npm run build
npm run preview
```

For preview, keep the API running and use the default port 4173. The build compiles the TypeScript application and generates the Firebase worker separately. CI executes the domain and local API tests; no Firebase secrets are required by CI.

The tests verify original simulation behavior, live payload validation, idempotent state reconciliation, preserving read state, permission-independent inbox history, installation separation, subscription suppression and API persistence across restart. With no Google credentials, FCM failure handling can be tested, but real FCM transport and OS display must be verified with your own Firebase project.

## 5. Troubleshooting

- **Not connected**: verify every Web configuration value and public VAPID key, restart Vite, check browser support and notification settings.
- **Failed FCM send**: inspect the backend logs for Firebase error codes. Confirm ADC credentials, IAM permission, matching Firebase project and enabled Cloud Messaging API. An accepted FCM request does not guarantee browser delivery.
- **Service worker activation / registration**: check DevTools > Application > Service Workers, ensure the worker URL is served with JavaScript MIME type. On localhost, remove an old registration if necessary and reload before enabling again.
- **No OS notification**: check system notification settings, browser permission, Do Not Disturb, online status, OS/browser background support. In-app catch-up does not depend on OS display.
- **Inbox sync unavailable**: verify the Node API is running, the app was registered, and the page is on one of the allowed localhost origins. If you clear site storage, re-enable notifications; a new installation has a new history.

## 6. Deliberate limits and production next steps

This is a local portfolio demo, not a public multi-user messaging service. Never expose the Vite proxy or local API publicly. For hosted use, add real account authentication and authorization, token ownership verification, CSRF/rate limiting, HTTPS, a durable database, transactional outbox/retries, token rotation and revocation, delivery telemetry and retention policies. The JSON data file and in-memory cache are single-process and unbounded; browser data is not synchronized across devices. A production account should have server-side read state.

This version demonstrates Relay-originated messages, not arbitrary Firebase Console notification campaigns. Console sends may display native OS notifications, but they are not guaranteed to be persisted as Relay inbox records. Send via Relay's UI or CLI to exercise the intended contract. GitHub Pages by itself cannot host the Admin SDK API; production deployment requires a separately secured backend.

Notification permission and reliable background delivery depend on browser and OS support. Sensitive notification content may appear on a lock screen; use fictional data here.

Docs:
- https://firebase.google.com/docs/cloud-messaging/web/receive-messages
- https://firebase.google.com/docs/cloud-messaging/js/client
- https://firebase.google.com/docs/cloud-messaging/send/admin-sdk
- https://firebase.google.com/docs/admin/setup/

### Verified during implementation

- 13 automated tests passed, including the restart/persistence test.
- The production app and self-contained Firebase worker compiled.
- Headless Chromium with a real local API and deliberately unconfigured Firebase verified foreground toast through five-second inbox reconciliation, read-state persistence, a new event while the tab was closed, reopen/catch-up toast, deduplication and narrow mobile width without horizontal overflow or browser errors.
- FCM provider acceptance, foreground SDK callbacks and native OS notification delivery still require a configured Firebase project and supported browser. The browser smoke test did not pretend to exercise real push.
