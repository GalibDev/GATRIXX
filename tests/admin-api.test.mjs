import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminHandler } from '../server/admin-api.mjs';
import { site, slides, stats, projects, members, events } from '../src/data/site.ts';
const content = () => structuredClone({ site, slides, stats, projects, members, events });
const baseEnv = { ADMIN_UIDS: 'owner', CLOUDINARY_CLOUD_NAME: 'test-cloud', CLOUDINARY_API_KEY: 'test-key', CLOUDINARY_API_SECRET: 'private-secret', DEPLOY_HOOK_URL: 'https://api.vercel.com/v1/integrations/deploy/project/secret' };
function setup({ token = { uid: 'owner' }, revoked = false, env = baseEnv, fetcher = async () => ({ ok: true }) } = {}) {
  const records = new Map(); const verifications = [];
  const snapshot = key => ({ exists: records.has(key), data: () => records.get(key) });
  const db = {
    doc: path => ({ path, get: async () => snapshot(path) }),
    runTransaction: async callback => { const writes = []; const result = await callback({ get: async ref => snapshot(ref.path), set: (ref, value) => writes.push([ref.path, structuredClone(value)]) }); for (const [key, value] of writes) records.set(key, value); return result; },
  };
  const handler = createAdminHandler({ env, now: () => 1700000000000, fetcher, getServices: () => ({ db, serverTimestamp: () => 'server-time', auth: { verifyIdToken: async (value, checkRevoked) => { verifications.push([value, checkRevoked]); if (revoked) throw new Error('secret SDK detail'); return token; } } }) });
  async function request(action, data = {}, override = {}) {
    const req = { method: 'POST', headers: { host: 'gatrixx.vercel.app', origin: 'https://gatrixx.vercel.app', 'content-type': 'application/json', authorization: 'Bearer signed-token' }, body: { action, data }, ...override };
    const res = { headers: {}, statusCode: 200, body: null, setHeader(key, value) { this.headers[key] = value; }, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
    await handler(req, res); return res;
  }
  return { records, request, verifications };
}
test('rejects wrong method, absent tokens, cross-origin requests and malformed JSON', async () => {
  const { request, records, verifications } = setup();
  assert.equal((await request('getDraft', {}, { method: 'GET' })).statusCode, 405);
  assert.equal((await request('getDraft', {}, { headers: { 'content-type': 'application/json' } })).statusCode, 401);
  assert.equal((await request('getDraft', {}, { headers: { host: 'gatrixx.vercel.app', origin: 'https://evil.test' } })).statusCode, 403);
  assert.equal((await request('getDraft', {}, { body: '{' })).statusCode, 400);
  assert.equal(records.size, 0); assert.equal(verifications.length, 0);
});
test('requires a verified, non-revoked and server-approved account', async () => {
  const outsider = setup({ token: { uid: 'outsider' } });
  assert.equal((await outsider.request('saveDraft', { content: content(), revision: 0, uid: 'owner', admin: true })).statusCode, 403);
  assert.equal(outsider.records.size, 0);
  const revoked = setup({ revoked: true }); const response = await revoked.request('getDraft');
  assert.equal(response.statusCode, 401); assert.deepEqual(revoked.verifications, [['signed-token', true]]);
  assert.equal(JSON.stringify(response.body).includes('secret SDK detail'), false);
});
test('saves valid drafts, loads them, and rejects stale revisions without overwriting', async () => {
  const { request, records } = setup();
  assert.deepEqual((await request('getDraft')).body.data, { content: null, revision: 0 });
  assert.equal((await request('saveDraft', { content: content(), revision: 0 })).body.data.revision, 1);
  assert.equal((await request('getDraft')).body.data.revision, 1);
  const changed = content(); changed.site.name = 'Changed';
  assert.equal((await request('saveDraft', { content: changed, revision: 0 })).statusCode, 409);
  assert.equal(records.get('content/draft').content.site.name, 'GATRIX');
  assert.equal(records.has('content/published'), false);
});
test('invalid content cannot be saved or published', async () => {
  const { request, records } = setup(); const invalid = content(); invalid.slides = [];
  assert.equal((await request('saveDraft', { content: invalid, revision: 0 })).statusCode, 400);
  records.set('content/draft', { content: invalid, revision: 1 });
  assert.equal((await request('publishContent', { revision: 1 })).statusCode, 400);
  assert.equal(records.has('content/published'), false);
});
test('notice edits persist in drafts and publishing excludes hidden notices', async () => {
  const { request, records } = setup();
  const notice = { title: 'Team announcement', date: 'Nov 27, 2026', iso: '2026-11-27', body: 'Workshop details\nBring your ideas.', visibility: 'visible', link: '', linkLabel: 'Learn more' };
  const draft = { ...content(), notices: [notice, { ...notice, title: 'Unreleased announcement', visibility: 'hidden' }] };
  assert.equal((await request('saveDraft', { content: draft, revision: 0 })).statusCode, 200);
  assert.equal((await request('getDraft')).body.data.content.notices.length, 2);
  assert.equal((await request('publishContent', { revision: 1 })).body.data.deploymentRequested, true);
  assert.deepEqual(records.get('content/published').content.notices, [notice]);
  assert.equal(records.get('content/draft').content.notices.length, 2);
});
test('upload signing is rate limited and never returns its API secret', async () => {
  const { request, records } = setup();
  const response = await request('signImageUpload'); assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.upload_preset, 'gatrix_admin');
  assert.equal(JSON.stringify(response.body).includes(baseEnv.CLOUDINARY_API_SECRET), false);
  records.set('uploadLimits/owner', { startedAt: 1700000000000, count: 60 });
  assert.equal((await request('signImageUpload')).statusCode, 429);
});
test('publishes only saved revision and reports deployment-hook failure honestly', async () => {
  let calls = 0;
  const { request, records } = setup({ fetcher: async () => { calls++; throw new Error('hook failed'); } });
  await request('saveDraft', { content: content(), revision: 0 });
  assert.equal((await request('publishContent', { revision: 0 })).statusCode, 409); assert.equal(calls, 0);
  const response = await request('publishContent', { revision: 1 });
  assert.equal(response.body.data.deploymentRequested, false); assert.equal(records.get('content/published').revision, 1);
  assert.equal(calls, 1);
});
test('refuses arbitrary hook destinations and exposes no credentials when misconfigured', async () => {
  const { request, records } = setup({ env: { ...baseEnv, DEPLOY_HOOK_URL: 'http://169.254.169.254/metadata' } });
  await request('saveDraft', { content: content(), revision: 0 });
  assert.equal((await request('publishContent', { revision: 1 })).statusCode, 503);
  assert.equal(records.has('content/published'), false);
  const handler = createAdminHandler({ getServices: () => { throw new Error('PRIVATE KEY'); } });
  const res = { setHeader() {}, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
  await handler({ method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer token' }, body: { action: 'getDraft' } }, res);
  assert.equal(res.statusCode, 503); assert.equal(JSON.stringify(res.body).includes('PRIVATE KEY'), false);
});
