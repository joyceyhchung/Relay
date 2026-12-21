# Relay — Communications & Notification Center

A one-hour React + TypeScript portfolio exercise inspired by Zillow's Communications Delivery Platform role. Relay is an original, fictional real-estate notification center. No Zillow assets, private APIs, or real customer information are used.

## Run locally

Prerequisite: Node.js 24+ (Node 24 was selected so the built-in test runner can execute TypeScript directly).

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite (normally http://localhost:5173).

```bash
npm test     # domain-level automated tests
npm run build # TypeScript type check and production bundle
npm run preview # serve production build locally
```

Stack: React 19.3.1, TypeScript 5.9, Vite 8, native CSS, Node test runner. React and Vite are pinned; package-lock.json records the installed dependency versions.

## Requirements / acceptance criteria

- View notifications, filter by unread status and category, and mark individually or collectively as read.
- Edit channel preferences for each notification topic (in-app, simulated push, simulated email).
- Persist preferences locally, with sensible defaults on corrupt or unavailable storage.
- Simulate a new event and inspect the routed and suppressed channels.
- Replay the identical event ID without adding duplicate entries or log records.
- Surface unread high-priority notifications in a dismissible banner.
- Work on desktop and narrow mobile screens, with native accessible controls and keyboard focus.

## Architecture

```text
Event simulator       Preference controls       Feed actions
       |                       |                      |
       +-----------------------+----------------------+
                               |
                     React useReducer
                               |
       +-----------------------+----------------------+
       |                       |                      |
  Routing rules          Notification feed        Routing log
  + deduplication        + read/banner state      (last 8)
       |
  Preferences --> localStorage (via effect)
```

- `src/domain/notifications.ts`: strongly typed event/action contracts, pure routing function and immutable reducer.
- `src/domain/demo.ts`: fictional fixtures, event creation, versioned preference persistence.
- `src/App.tsx`: orchestration, derived feed/counts, stable callbacks and storage side effect.
- `src/components/`: presentation components for feed, subscription preferences and event simulation.
- `tests/notifications.test.ts`: executable domain-level tests.

### Why these decisions?

The same typed event shape can be emitted by a real backend, FCM web push adapter or SDK callback. The reducer is the source of truth; a preference update and an event dispatch are processed in order, and replay is idempotent for the current session. This loosely models at-least-once event delivery. No actual outbound notifications are sent.

React.memo on rows and count, stable callbacks, and structural sharing avoid unnecessary component execution when unrelated state changes. Derived counts and filters are calculated from the feed, rather than separately stored or synchronized. React.memo is an optimization, not a guarantee of zero renders; verify with the React DevTools Profiler.

The delivery log exposes simulated routing decisions for troubleshooting, not production observability. The feed is intentionally transient; preferences persist on the same origin. A disabled in-app channel affects new events, not existing feed history.

## One-hour implementation plan

| Time | Scope | Deliverable |
|---|---|---|
| 0–5 min | Scaffold React + TS and outline requirements | Vite project; typed event contracts |
| 5–17 min | Model state and routing | Reducer, preferences, ID deduplication |
| 17–32 min | Build inbox and banner | Filter, mark read, dismiss |
| 32–42 min | Build subscriptions and simulator | Channel matrix, local storage, replay |
| 42–52 min | Add domain tests and verify edge cases | Test routing, replay, structural sharing |
| 52–60 min | CSS, accessibility check and README | Responsive layout; build and demo |

This is an estimated implementation timebox for a developer familiar with React, not a measured coding session.

## Two-minute interview demo

1. Open the notification center. Show unread count, filters and high-priority banner.
2. Emit a Messages event. Show the new unread item and routing decision.
3. Replay the last event. The feed count and log length stay unchanged.
4. Disable In-app for Messages. Emit again; Push and Email are still routed in simulation, but the inbox stays unchanged.
5. Disable all channels for that topic and emit: all channels are suppressed.
6. Mark one item as read and demonstrate that other row references are preserved (see unit test or React profiler).
7. Refresh: preferences persist, sample inbox resets. Run tests and build.

## Deliberate limitations and follow-up GitHub issues

- Actual provider integration, authentication and server-authoritative preferences are out of scope. In production, routing and deduplication must be enforced server-side.
- Client-side deduplication grows with the session; production would bound retention and/or persist event IDs server-side with a unique constraint.
- Add cursor pagination and virtualization for large notification history.
- Add actual transport adapter with reconnection, ordering, retries, and freshness guarantees.
- Add React Testing Library and browser integration tests; current tests cover pure business rules only.
- Add automated accessibility audits and real keyboard/screen-reader testing.
- Add authenticated preference sync, delivery telemetry, correlation IDs, and error boundaries.
- Critical account notifications are configurable within this demo; a real system may have mandatory security/transactional messages with distinct legal and product rules.

## Application relevance

| Zillow focus | Relay implementation |
|---|---|
| Subscription preference center | Per-topic, per-channel preferences |
| In-app notification feed | Typed feed with read state and filters |
| On-site banners | High-priority notification banner |
| Performance | Memoized rows and count, immutable updates |
| Reliability | Session-level event deduplication, storage fallback |
| Engineering quality | Pure reducer tests, strict TypeScript, documented boundaries |
| Troubleshooting | Simulated delivery routing log |

Source: https://zillow.wd5.myworkdayjobs.com/en-US/Zillow_Group_External/job/Senior-Software-Development-Engineer--FrontEnd_P752181-1

Connect this to your experience: explain how Firebase Cloud Messaging and Zoom/Twilio SDK callbacks could enter the same event boundary, while keeping React rendering independent of provider-specific behavior. Do not claim this project uses those actual SDKs.

## Verification

- Production build and strict TypeScript check passed.
- All nine domain tests passed.
- Manual-scripted Chromium smoke checks passed on the production bundle: receiving and replaying events, channel suppression, banner dismissal, mark-all-read, unread filtering, preference persistence, and mobile width with no horizontal overflow or page errors.
- Desktop and 375px mobile captures are included in `docs/`. Browser smoke checks were run during delivery; only domain tests are included in CI.

![Desktop notification center](docs/desktop.png)
