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

## Security model (server-side approval)

Privileged writes are performed by `pages/api/volunteer/approveRequest.ts`, which verifies the
caller's Firebase ID token and runs the approval in a Firestore transaction:

- Only the request's own `travellerId` may approve.
- The trip is created only when the request is `VOLUNTEER_ACCEPTED` and no trip exists yet.
- The trip's `travellerId`/`volunteerId` come from the request, never from client input.
- The notification recipient is derived from `matchedVolunteerId`, never from caller input.

`firestore.rules` therefore deny `companionTrips` creation and all `notifications` creation to
clients. Participants may still update their own consent flag and end a trip, restricted to
specific fields so neither side can rewrite the other's consent or the participant list.

Requires `FIREBASE_SERVICE_ACCOUNT` (service-account JSON) in the server environment. Without it
the route returns 503 rather than falling back to an insecure client write.

### Verified against the Firestore emulator

26 rule tests run under `firebase emulators:exec --only firestore`, covering two accounts
(traveller A, volunteer B) plus a stranger and an anonymous context: unauthorised approval,
volunteer-forged trips, cross-user and self-notification writes, cross-consent writes, participant
tampering, and reads of another user's request/notification/trip.

## Known limitations

- **Only approval runs server-side.** Volunteer acceptance (`compareAndSetRequestStatus`) and the
  trip start/complete/cancel writes still run from the client. Acceptance is permitted by the rules
  only through the request's pre-matching update path; moving it behind the API route is the
  remaining production step.
- **Trip lifecycle writes** are allowed to participants by the rules (field-restricted), not via a
  server route.
- **Build blocked upstream.** `next build` stops at `pages/_app.tsx:17`
  (`Cannot use namespace 'Libraries' as a type`), a pre-existing error in a shared file this module
  does not own. The volunteer module itself type-checks with zero errors.

### Status after the Firestore fix

`approveVolunteer` completes against Firestore: the request moves to `MATCHED`, the trip is created,
and the volunteer's notification is written by the server route.

**Volunteer acceptance does NOT work against Firestore yet.** Measured against the emulator, a
volunteer's client update to accept a request is rejected (`PERMISSION_DENIED`): the request's
update rule only permits the traveller before matching, and never permits the volunteer. Acceptance
therefore still needs its own server route (an `acceptRequest` API using the Admin SDK plus a
transaction). Until that exists the end-to-end flow works in `InMemoryStore` only.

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
