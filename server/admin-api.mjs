import { contentSchema } from '../shared/content.mjs';
import { uploadParameters, validRevision } from '../shared/security.mjs';

class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
function fail(status, code, message) { throw new ApiError(status, code, message); }
export function authorizedAdmin(token, env) {
  const allowed = (env.ADMIN_UIDS ?? '').split(',').map(uid => uid.trim()).filter(Boolean);
  return !!token?.uid && (token.admin === true || allowed.includes(token.uid));
}
function parseContent(value) {
  const parsed = contentSchema.safeParse(value);
  if (!parsed.success) fail(400, 'invalid-argument', parsed.error.issues.slice(0, 4).map(issue => `${issue.path.join('.')}: ${issue.message}`).join('\n'));
  return parsed.data;
}
function revision(data) {
  if (!validRevision(data?.revision)) fail(400, 'invalid-argument', 'A valid draft revision is required.');
  return data.revision;
}
function hookUrl(value) {
  try { const url = new URL(value); if (url.protocol === 'https:' && url.hostname === 'api.vercel.com' && url.pathname.startsWith('/v1/integrations/deploy/') && !url.username && !url.password) return url.href; } catch {}
  fail(503, 'failed-precondition', 'Configure a Vercel deployment hook before publishing.');
}

export function createAdminHandler({ getServices, env = process.env, fetcher = fetch, now = Date.now }) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); fail(405, 'method-not-allowed', 'Use POST for this endpoint.'); }
      const origin = req.headers.origin;
      if (origin) {
        let sameOrigin = false;
        try { sameOrigin = new URL(origin).host === req.headers.host; } catch {}
        if (!sameOrigin) fail(403, 'permission-denied', 'Cross-origin requests are not allowed.');
      }
      if (!String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) fail(415, 'invalid-argument', 'Send a JSON request.');
      const bearer = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '');
      if (!bearer || bearer[1].length > 16384) fail(401, 'unauthenticated', 'Sign in to continue.');
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || typeof body !== 'object' || JSON.stringify(body).length > 900000) fail(400, 'invalid-argument', 'Invalid or oversized request.');
      const actions = ['getDraft', 'saveDraft', 'signImageUpload', 'publishContent'];
      if (!actions.includes(body.action)) fail(400, 'invalid-argument', 'Unknown admin action.');
      let services;
      try { services = await getServices(); } catch { fail(503, 'failed-precondition', 'Firebase server credentials are not configured correctly.'); }
      let token;
      try { token = await services.auth.verifyIdToken(bearer[1], true); } catch { fail(401, 'unauthenticated', 'Your session expired or was revoked. Sign in again.'); }
      if (!authorizedAdmin(token, env)) fail(403, 'permission-denied', 'This account is not an approved administrator.');
      const { db, serverTimestamp } = services;
      const data = body.data;
      let result;
      if (body.action === 'getDraft') {
        const draft = await db.doc('content/draft').get();
        result = draft.exists ? { content: parseContent(draft.data().content), revision: draft.data().revision } : { content: null, revision: 0 };
      } else if (body.action === 'saveDraft') {
        const expected = revision(data); const content = parseContent(data?.content);
        await db.runTransaction(async transaction => {
          const ref = db.doc('content/draft'); const draft = await transaction.get(ref);
          if ((draft.data()?.revision ?? 0) !== expected) fail(409, 'aborted', 'Another admin changed this draft. Reload before saving.');
          transaction.set(ref, { content, revision: expected + 1, updatedAt: serverTimestamp(), updatedBy: token.uid });
        });
        result = { revision: expected + 1 };
      } else if (body.action === 'signImageUpload') {
        const cloud = env.CLOUDINARY_CLOUD_NAME; const key = env.CLOUDINARY_API_KEY; const secret = env.CLOUDINARY_API_SECRET;
        if (!cloud || !/^[\w-]+$/.test(cloud) || !key || !secret) fail(503, 'failed-precondition', 'Configure Cloudinary server environment variables first.');
        await db.runTransaction(async transaction => {
          const ref = db.doc(`uploadLimits/${token.uid}`); const snapshot = await transaction.get(ref); const prior = snapshot.data();
          const current = now(); const active = prior && current - prior.startedAt < 3600000;
          if (active && prior.count >= 60) fail(429, 'resource-exhausted', 'Hourly upload limit reached. Try again later.');
          transaction.set(ref, { startedAt: active ? prior.startedAt : current, count: active ? prior.count + 1 : 1 });
        });
        result = uploadParameters(cloud, key, secret, now());
      } else {
        const expected = revision(data); const hook = hookUrl(env.DEPLOY_HOOK_URL);
        await db.runTransaction(async transaction => {
          const draft = await transaction.get(db.doc('content/draft'));
          if (!draft.exists || draft.data().revision !== expected) fail(409, 'aborted', 'Draft changed. Reload and review before publishing.');
          const content = parseContent(draft.data().content);
          content.notices = content.notices.filter(notice => notice.visibility === 'visible');
          transaction.set(db.doc('content/published'), { content, revision: expected, publishedAt: serverTimestamp() });
        });
        let deploymentRequested = false;
        try { const response = await fetcher(hook, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000) }); deploymentRequested = response.ok; } catch {}
        result = { revision: expected, deploymentRequested };
      }
      return res.status(200).json({ data: result });
    } catch (error) {
      if (error instanceof ApiError) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
      if (error instanceof SyntaxError) return res.status(400).json({ error: { code: 'invalid-argument', message: 'Send valid JSON.' } });
      // Never send SDK errors, credentials, stack traces, or hook URLs to clients.
      return res.status(500).json({ error: { code: 'internal', message: 'Admin request failed. Check Firebase permissions and Vercel function logs.' } });
    }
  };
}
