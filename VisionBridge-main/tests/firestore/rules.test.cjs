/**
 * Firestore security-rule tests, run against the emulator.
 * Two accounts: TRAVELLER (A) owns the request, VOLUNTEER (B) accepts it.
 */
const { readFileSync } = require('fs');
const { resolve } = require('path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, collection, getDocs } = require('firebase/firestore');

const PROJECT_ID = 'waymate-rules-test';
const RULES = readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8');

const TRAVELLER = 'traveller-A';
const VOLUNTEER = 'volunteer-B';
const STRANGER = 'stranger-X';
const REQUEST_ID = 'req-1';
const TRIP_ID = 'req-1-trip';

let testEnv;
const results = [];
function record(name, fn) {
  return async () => {
    try { await fn(); results.push([name, 'PASS']); }
    catch (e) { results.push([name, 'FAIL: ' + (e.message || e).split('\n')[0]]); throw e; }
  };
}

const asTraveller = () => testEnv.authenticatedContext(TRAVELLER).firestore();
const asVolunteer = () => testEnv.authenticatedContext(VOLUNTEER).firestore();
const asStranger = () => testEnv.authenticatedContext(STRANGER).firestore();
const asAnon = () => testEnv.unauthenticatedContext().firestore();

const requestDoc = (status = 'VOLUNTEER_ACCEPTED') => ({
  requestId: REQUEST_ID,
  travellerId: TRAVELLER,
  travellerDisplayName: 'Ada',
  matchedVolunteerId: status === 'PENDING_MATCHING' ? null : VOLUNTEER,
  matchedVolunteerName: 'Sam',
  originArea: 'Shibuya Station area',
  destinationArea: 'Ebisu Station area',
  departureTime: '2026-12-12T09:00:00Z',
  assistanceType: 'ESCORT',
  status,
  route: { path: [{ latitude: 35, longitude: 139 }], distanceMetres: 865, durationSeconds: 720 },
  createdAt: '2026-12-12T08:00:00Z',
  updatedAt: '2026-12-12T08:00:00Z',
  expiresAt: '2026-12-12T09:30:00Z',
});

const tripDoc = (over = {}) => ({
  tripId: TRIP_ID,
  requestId: REQUEST_ID,
  travellerId: TRAVELLER,
  travellerName: 'Ada',
  volunteerId: VOLUNTEER,
  volunteerName: 'Sam',
  participantIds: [TRAVELLER, VOLUNTEER],
  status: 'MATCHED',
  meetingPoint: { latitude: 35, longitude: 139 },
  meetingInstructions: 'Meet at Shibuya Station area.',
  consent: { traveller: false, volunteer: false },
  sharingActive: false,
  createdAt: '2026-12-12T09:00:00Z',
  sessionExpiresAt: '2030-01-01T00:00:00Z',
  ...over,
});

const notification = (recipientId, creator) => ({
  notificationId: `n-${creator}`,
  recipientId,
  type: 'VOLUNTEER_TRAVELLER_APPROVED',
  requestId: REQUEST_ID,
  message: 'The traveller approved you for this request.',
  createdAt: '2026-12-12T09:00:00Z',
  read: false,
});

(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: RULES, host: '127.0.0.1', port: 8080 },
  });

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const admin = ctx.firestore();
    await setDoc(doc(admin, 'companionTrips', TRIP_ID), tripDoc());
    await setDoc(doc(admin, 'matchCandidates', `${REQUEST_ID}_${VOLUNTEER}`), {
      volunteerId: VOLUNTEER, requestId: REQUEST_ID, visible: { routeOverlapPercent: 92 },
    });
  });

  const tests = [
    // ---- Workflow: what must be ALLOWED ----
    ['traveller creates own request', () => assertSucceeds(
      setDoc(doc(asTraveller(), 'assistanceRequests', REQUEST_ID), requestDoc('PENDING_MATCHING')))],
    ['volunteer writes own availability', () => assertSucceeds(
      setDoc(doc(asVolunteer(), 'volunteerAvailability', VOLUNTEER), {
        volunteerId: VOLUNTEER, available: true, departureTime: '2026-12-12T09:00:00Z',
        routePath: [{ latitude: 35, longitude: 139 }], originArea: 'A', destinationArea: 'B',
        maxExtraDistanceMetres: 500, maxExtraTimeSeconds: 600,
        boundingBox: { minLat: 34, maxLat: 36, minLon: 138, maxLon: 140 }, updatedAt: '2026-12-12T08:00:00Z',
      }))],
    ['volunteer reads notified request', () => assertSucceeds(
      getDoc(doc(asVolunteer(), 'assistanceRequests', REQUEST_ID)))],
    ['traveller reads own request', () => assertSucceeds(
      getDoc(doc(asTraveller(), 'assistanceRequests', REQUEST_ID)))],

    // ---- Trip creation is server-only ----
    ['volunteer CANNOT create trip', () => assertFails(
      setDoc(doc(asVolunteer(), 'companionTrips', TRIP_ID), tripDoc()))],
    ['traveller CANNOT create trip (server-only)', () => assertFails(
      setDoc(doc(asTraveller(), 'companionTrips', TRIP_ID), tripDoc()))],
    ['stranger CANNOT create trip', () => assertFails(
      setDoc(doc(asStranger(), 'companionTrips', TRIP_ID), tripDoc()))],

    // ---- Request approval by wrong user ----
    ['different traveller CANNOT approve', () => assertFails(
      updateDoc(doc(asStranger(), 'assistanceRequests', REQUEST_ID), { status: 'MATCHED' }))],
    ['volunteer CANNOT approve on traveller behalf', () => assertFails(
      updateDoc(doc(asVolunteer(), 'assistanceRequests', REQUEST_ID), { status: 'MATCHED' }))],
    ['traveller CANNOT set own request to MATCHED from client', () => assertFails(
      updateDoc(doc(asTraveller(), 'assistanceRequests', REQUEST_ID), { status: 'MATCHED' }))],
    ['volunteer CANNOT self-accept via status write', () => assertFails(
      updateDoc(doc(asVolunteer(), 'assistanceRequests', REQUEST_ID), { matchedVolunteerId: VOLUNTEER }))],

    // ---- Notifications ----
    ['user CANNOT write notification for another recipient', () => assertFails(
      setDoc(doc(asVolunteer(), 'notifications', 'n-forged'), notification(STRANGER, 'forged')))],
    ['traveller CANNOT write notification for volunteer', () => assertFails(
      setDoc(doc(asTraveller(), 'notifications', 'n-forged2'), notification(VOLUNTEER, 'forged2')))],
    ['user CANNOT write notification for self', () => assertFails(
      setDoc(doc(asVolunteer(), 'notifications', 'n-self'), notification(VOLUNTEER, 'self')))],

    // ---- Trip consent + lifecycle ----
    ['traveller CANNOT set volunteer consent', () => assertFails(
      updateDoc(doc(asTraveller(), 'companionTrips', TRIP_ID), { 'consent.volunteer': true }))],
    ['volunteer CANNOT set traveller consent', () => assertFails(
      updateDoc(doc(asVolunteer(), 'companionTrips', TRIP_ID), { 'consent.traveller': true }))],
    ['volunteer CAN set own consent', () => assertSucceeds(
      updateDoc(doc(asVolunteer(), 'companionTrips', TRIP_ID), { 'consent.volunteer': true, sharingActive: false }))],
    ['traveller CAN set own consent', () => assertSucceeds(
      updateDoc(doc(asTraveller(), 'companionTrips', TRIP_ID), { 'consent.traveller': true, sharingActive: false }))],
    ['stranger CANNOT read trip', () => assertFails(
      getDoc(doc(asStranger(), 'companionTrips', TRIP_ID)))],
    ['participant CAN read trip', () => assertSucceeds(
      getDoc(doc(asVolunteer(), 'companionTrips', TRIP_ID)))],
    ['stranger CANNOT set consent', () => assertFails(
      updateDoc(doc(asStranger(), 'companionTrips', TRIP_ID), { 'consent.traveller': true }))],
    ['traveller CAN complete trip', async () => {
      await assertSucceeds(updateDoc(doc(asTraveller(), 'companionTrips', TRIP_ID), {
        status: 'COMPLETED', sharingActive: false, consent: { traveller: false, volunteer: false },
      }));
      const snap = await getDoc(doc(asVolunteer(), 'companionTrips', TRIP_ID));
      if (snap.data().status !== 'COMPLETED') throw new Error('status not persisted');
      if (snap.data().sharingActive !== false) throw new Error('sharing not stopped');
    }],
    ['traveller CANNOT change trip participantIds', () => assertFails(
      updateDoc(doc(asTraveller(), 'companionTrips', TRIP_ID), { participantIds: [TRAVELLER, STRANGER] }))],

    // ---- Privacy of other data ----
    ['anonymous CANNOT read requests', () => assertFails(
      getDoc(doc(asAnon(), 'assistanceRequests', REQUEST_ID)))],
    ['stranger CANNOT read traveller requests', () => assertFails(
      getDoc(doc(asStranger(), 'assistanceRequests', REQUEST_ID)))],
    ['user CANNOT read others notifications', () => assertFails(
      getDoc(doc(asTraveller(), 'notifications', 'n-other')))],
  ];

  let failed = 0;
  for (const [name, fn] of tests) {
    try { await record(name, fn)(); }
    catch { failed++; }
  }

  console.log('\n=== Firestore rules results ===');
  for (const [n, r] of results) console.log(`${r === 'PASS' ? 'PASS' : 'FAIL'}  ${n}${r === 'PASS' ? '' : ' -> ' + r}`);
  console.log(`\n${results.length - failed}/${results.length} passed`);
  await testEnv.cleanup();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR:', e); process.exit(2); });
