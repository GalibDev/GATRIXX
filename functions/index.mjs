import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { setGlobalOptions } from 'firebase-functions/v2';
import { defineSecret, defineString } from 'firebase-functions/params';
import { contentSchema } from './shared/content.mjs';
import { isAdmin, validRevision, uploadParameters } from './shared/security.mjs';

initializeApp();
setGlobalOptions({ region: 'asia-south1', maxInstances: 3 });
const db = getFirestore();
const cloudName = defineString('CLOUDINARY_CLOUD_NAME');
const apiKey = defineString('CLOUDINARY_API_KEY');
const apiSecret = defineSecret('CLOUDINARY_API_SECRET');
const deployHook = defineSecret('DEPLOY_HOOK_URL');
function authorize(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to continue.');
  if (!isAdmin(request.auth)) throw new HttpsError('permission-denied', 'An administrator account is required.');
}
function revisionOf(request) {
  if (!validRevision(request.data?.revision)) throw new HttpsError('invalid-argument', 'A valid draft revision is required.');
  return request.data.revision;
}
function validated(value) {
  const result = contentSchema.safeParse(value);
  if (!result.success) throw new HttpsError('invalid-argument', result.error.issues.slice(0, 4).map(issue => `${issue.path.join('.')}: ${issue.message}`).join('\n'));
  return result.data;
}

export const saveDraft = onCall(async request => {
  authorize(request);
  const revision = revisionOf(request);
  const content = validated(request.data?.content);
  const ref = db.doc('content/draft');
  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if ((snapshot.data()?.revision ?? 0) !== revision) throw new HttpsError('aborted', 'Another admin changed this draft. Reload before saving.');
    transaction.set(ref, { content, revision: revision + 1, updatedAt: FieldValue.serverTimestamp(), updatedBy: request.auth.uid });
  });
  return { revision: revision + 1 };
});

export const signImageUpload = onCall({ secrets: [apiSecret] }, async request => {
  authorize(request);
  // Shared per-admin rate limit across instances. No arbitrary signing endpoint.
  await db.runTransaction(async transaction => {
    const ref = db.doc(`uploadLimits/${request.auth.uid}`);
    const snapshot = await transaction.get(ref);
    const prior = snapshot.data(); const now = Date.now();
    const active = prior && now - prior.startedAt < 3600000;
    if (active && prior.count >= 60) throw new HttpsError('resource-exhausted', 'Hourly upload limit reached. Try again later.');
    transaction.set(ref, { startedAt: active ? prior.startedAt : now, count: active ? prior.count + 1 : 1 });
  });
  return uploadParameters(cloudName.value(), apiKey.value(), apiSecret.value());
});

export const publishContent = onCall({ secrets: [deployHook], timeoutSeconds: 30 }, async request => {
  authorize(request);
  const revision = revisionOf(request);
  const hook = deployHook.value();
  if (!hook.startsWith('https://')) throw new HttpsError('failed-precondition', 'Configure an HTTPS deployment hook before publishing.');
  await db.runTransaction(async transaction => {
    const draft = await transaction.get(db.doc('content/draft'));
    if (!draft.exists || draft.data().revision !== revision) throw new HttpsError('aborted', 'Draft changed. Reload and review before publishing.');
    const content = validated(draft.data().content);
    transaction.set(db.doc('content/published'), { content, revision, publishedAt: FieldValue.serverTimestamp() });
  });
  try {
    const result = await fetch(hook, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000) });
    if (!result.ok) throw new Error('Deployment hook rejected request.');
    return { revision, deploymentRequested: true };
  } catch {
    // Snapshot remains recoverable: publishing again retries the deploy hook.
    return { revision, deploymentRequested: false };
  }
});
