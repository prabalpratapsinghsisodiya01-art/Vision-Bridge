/**
 * Exercises the real firebase/firestore SDK (not a mock) against the emulator:
 * the exact operations firestoreStore.ts performs for the approval workflow.
 */
const { initializeApp, deleteApp } = require('firebase/app');
const { initializeFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, updateDoc, collection, query, where, getDocs, runTransaction } =
  require('firebase/firestore');

(async () => {
  const app = initializeApp({ projectId: 'waymate-rules-test', apiKey: 'fake' }, 'sdk-check');
  const db = initializeFirestore(app, {}, 'sdk-check');
  connectFirestoreEmulator(db, '127.0.0.1', 8080);

  const out = [];
  const check = (name, ok, detail = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' -> ' + detail : ''}`);

  try {
    // 1. write + read a request (createRequest / getRequest)
    const reqRef = doc(db, 'assistanceRequests', 'sdk-req-1');
    await setDoc(reqRef, {
      requestId: 'sdk-req-1', travellerId: 'traveller-A', travellerDisplayName: 'Ada',
      matchedVolunteerId: 'volunteer-B', matchedVolunteerName: 'Sam',
      originArea: 'Shibuya', destinationArea: 'Ebisu', departureTime: '2026-12-12T09:00:00Z',
      assistanceType: 'ESCORT', status: 'VOLUNTEER_ACCEPTED', createdAt: 'x', updatedAt: 'x', expiresAt: 'y',
    });
    const read = await getDoc(reqRef);
    check('setDoc/getDoc request', read.exists() && read.data().travellerId === 'traveller-A');

    // 2. transaction compare-and-set (compareAndSetRequestStatus)
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(reqRef);
      if (snap.data().status !== 'VOLUNTEER_ACCEPTED') throw new Error('CONFLICT');
      tx.update(reqRef, { status: 'MATCHED', updatedAt: new Date().toISOString() });
    });
    check('runTransaction CAS', (await getDoc(reqRef)).data().status === 'MATCHED');

    // 3. second CAS on same precondition must fail (duplicate prevention)
    let conflicted = false;
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(reqRef);
        if (snap.data().status !== 'VOLUNTEER_ACCEPTED') throw new Error('CONFLICT');
        tx.update(reqRef, { status: 'MATCHED' });
      });
    } catch (e) { conflicted = /CONFLICT/.test(e.message); }
    check('duplicate CAS rejected', conflicted);

    // 4. trip doc with participantIds + array-contains query (listTrips)
    const tripRef = doc(db, 'companionTrips', 'sdk-req-1-trip');
    await setDoc(tripRef, {
      tripId: 'sdk-req-1-trip', requestId: 'sdk-req-1', travellerId: 'traveller-A',
      volunteerId: 'volunteer-B', participantIds: ['traveller-A', 'volunteer-B'],
      status: 'MATCHED', consent: { traveller: false, volunteer: false }, sharingActive: false,
    });
    const q = query(collection(db, 'companionTrips'), where('participantIds', 'array-contains', 'volunteer-B'));
    const trips = await getDocs(q);
    check('array-contains listTrips', trips.size === 1 && trips.docs[0].data().travellerId === 'traveller-A');

    // 5. dotted-field consent update (setConsent)
    await updateDoc(tripRef, { 'consent.traveller': true });
    const after = await getDoc(tripRef);
    check('dotted consent update', after.data().consent.traveller === true && after.data().consent.volunteer === false);

    // 6. live location subcollection overwrite (writeLiveLocation)
    await setDoc(doc(db, 'companionTrips', 'sdk-req-1-trip', 'liveLocation', 'current'), {
      latitude: 35.001, longitude: 139.002, updatedBy: 'traveller-A', updatedAt: new Date().toISOString(),
    });
    const live = await getDoc(doc(db, 'companionTrips', 'sdk-req-1-trip', 'liveLocation', 'current'));
    check('liveLocation subcollection', live.exists() && live.data().updatedBy === 'traveller-A');

    // 7. availability query shape used by listAvailableVolunteers
    await setDoc(doc(db, 'volunteerAvailability', 'v1'), { volunteerId: 'v1', available: true, departureTime: '2026-12-12T09:00:00Z' });
    const aq = query(collection(db, 'volunteerAvailability'), where('available', '==', true), where('departureTime', '>=', '2026-12-12T08:00:00Z'));
    check('availability compound query', (await getDocs(aq)).size === 1);
  } catch (e) {
    check('SDK execution', false, e.code || e.message);
  }

  console.log('\n=== firebase SDK behaviour (real SDK, emulator) ===');
  out.forEach((l) => console.log(l));
  const failed = out.filter((l) => l.startsWith('FAIL')).length;
  console.log(`\n${out.length - failed}/${out.length} passed`);
  await deleteApp(app);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('HARNESS ERROR:', e); process.exit(2); });
