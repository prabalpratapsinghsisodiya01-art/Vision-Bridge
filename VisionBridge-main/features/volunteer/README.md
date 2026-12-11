# Volunteer Assistance System

Module: `VisionBridge-main/features/volunteer/`. Built as an independent subsystem; no existing
camera, speech, navigation or analysis file was modified.

## Integration requirements (read before running)

1. **Dependencies** — add to `VisionBridge-main/package.json`:
   `"firebase": "^10.14.1"`. Install with `pnpm install`.
2. **Environment** — add to `.env.local`:
   ```
   NEXT_PUBLIC_FIREBASE_API_KEY=
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=
   ```
   The pages render a setup notice when these are absent instead of pretending to sign in.
3. **Security rules** — deploy `firestore.rules`.
4. **Routes** — `/volunteer`, `/volunteer/traveller`, `/volunteer/trip` are thin re-exports.

## Implemented

- Matching engine, state machine, atomic volunteer accept
- Persistence for availability, requests, trips, consents, notifications, blocks, reports and a
  single overwritten live-location document (no location history)
- Traveller approve/reject, volunteer accept/decline, trip start/complete/cancel
- Two-party location consent, unilateral revoke, stale-session expiry
- Firestore rules, and an in-memory store used by tests and demo mode

## Not implemented (be explicit with reviewers)

- **Push notifications.** No FCM/Web Push exists in this repo and none was tested. Only the in-app
  notification data layer (`notificationService.ts`) is implemented.
- **Real-time listeners.** Pages refresh on action rather than subscribing with `onSnapshot`.
- **Traveller profile screen** (Phase 2): types exist, no edit UI yet.
- **Typed verification process.** `isVerified()` only returns true for `VERIFIED`; no flow sets it.

## Known limitation: write security rules

`firestore.rules` denies client writes to `assistanceRequests` status, `companionTrips`,
`matchCandidates` and `notifications`, while the status transitions in this build run from the
client.

### Decision: left as-is (accepted, not a bug)

The rules are deliberately unchanged. Consequence, stated plainly: **with these rules deployed,
the two-account demo stops at the accept step.** `createRequest` and `saveAvailability` succeed,
because the rules allow a traveller to create their own request and a volunteer to write their own
availability document. Every later step is rejected by Firestore:

| Step | Result with these rules |
| --- | --- |
| Create request, save availability | Allowed |
| Volunteer accept (`compareAndSetRequestStatus`) | Rejected |
| Traveller approve, trip start/complete/cancel | Rejected |
| Report / block | Allowed (rules permit create) |

So `volunteerAccepts`, `approveVolunteer`, `startTrip`, `completeTrip` and `cancelTrip` work only
against `InMemoryStore` (tests/demo mode), not against Firestore as configured. None of this was
tested against a live project.

Two further consequences, from the rule lines:

- `notifications` is `allow create, delete: if false` (`firestore.rules:68`), so `writeNotification`
  is rejected even for the accept step — the traveller never receives that notification.
- `companionTrips` is `allow write: if false` (`firestore.rules:46`), so `createTrip` also fails,
  which means `approveVolunteer` cannot complete against Firestore.

If the demo later needs the full flow, either loosen these rules for the hackathon, or move the
transitions into API routes using the Admin SDK. The latter is the correct production design.

## Testing

The engine and workflow tests use Node's built-in runner and need no dependencies:

```bash
node --experimental-strip-types --no-warnings \
  --import "data:text/javascript,import{register}from'node:module';register('file:///<path>/ts-resolver.mjs')" \
  --test <path>/match.test.mjs <path>/workflow.test.mjs
```

`ts-resolver.mjs` only appends `.ts` to relative imports so Node can load the project's
Next-style extensionless imports. Tests cover the Phase 13 checklist items 1-20.

## Matching scoring

`Match Score = Overlap x 0.60 + Time x 0.25 + Detour x 0.15` (configurable in `config/matching.ts`).
All inputs normalised to 0-100. Overlap is geographic: routes are resampled every 50 m and a
sample counts as overlapping within a 75 m threshold of the other route.
