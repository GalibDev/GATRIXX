// Run from functions/ with trusted Application Default Credentials.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
const uid = process.argv[2];
if (!uid) throw new Error('Usage: npm run grant-admin -- <Firebase Auth UID>');
initializeApp({ credential: applicationDefault() });
const auth = getAuth();
const user = await auth.getUser(uid);
await auth.setCustomUserClaims(uid, { ...user.customClaims, admin: true });
console.log('Admin claim granted. Sign out and sign in again to refresh the token.');
