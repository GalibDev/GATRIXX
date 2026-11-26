import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

export function getServices() {
  let app = getApps().find(candidate => candidate.name === 'gatrix-vercel');
  if (!app) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error('Firebase server credentials are not configured.');
    const account = JSON.parse(raw);
    if (!account.project_id || !account.client_email || !account.private_key ||
        (process.env.PUBLIC_FIREBASE_PROJECT_ID && account.project_id !== process.env.PUBLIC_FIREBASE_PROJECT_ID)) {
      throw new Error('Firebase server credentials do not match the project.');
    }
    app = initializeApp({ credential: cert(account), projectId: account.project_id }, 'gatrix-vercel');
  }
  return { auth: getAuth(app), db: getFirestore(app), serverTimestamp: () => FieldValue.serverTimestamp() };
}
