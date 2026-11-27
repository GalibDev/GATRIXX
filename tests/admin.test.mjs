import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { contentSchema, imageSchema } from '../shared/content.mjs';
import { validRevision, uploadParameters } from '../shared/security.mjs';
import { authorizedAdmin } from '../server/admin-api.mjs';
import { site, slides, stats, projects, members, events } from '../src/data/site.ts';
const fixture = () => structuredClone({ site, slides, stats, projects, members, events });

test('old content remains compatible and notice links and dates are validated', () => {
  assert.deepEqual(contentSchema.parse(fixture()).notices, []);
  const notice = { title: 'Workshop registration', date: 'Nov 27, 2026', iso: '2026-11-27', body: 'Join our next workshop.', visibility: 'visible', link: 'https://example.com/register', linkLabel: 'Register' };
  const value = { ...fixture(), notices: [notice] };
  assert.equal(contentSchema.parse(value).notices[0].title, notice.title);
  for (const changes of [{ link: 'javascript:alert(1)' }, { iso: '2026-02-30' }, { visibility: 'anyone' }, { title: '' }]) {
    assert.equal(contentSchema.safeParse({ ...value, notices: [{ ...notice, ...changes }] }).success, false);
  }
  assert.equal(contentSchema.safeParse({ ...value, notices: Array(31).fill(notice) }).success, false);
});

test('reference content is valid and plain text is preserved without execution', () => {
  const value = fixture(); value.projects[0].title = '<script>alert(1)</script>';
  assert.equal(contentSchema.parse(value).projects[0].title, value.projects[0].title);
});
test('rejects empty hero, oversize collections, unknown settings, invalid calendar dates', () => {
  for (const mutate of [data => { data.slides = []; }, data => { data.projects = Array(25).fill(data.projects[0]); }, data => { data.site.admin = true; }, data => { data.events[0].iso = '2026-02-30'; }]) {
    const value = fixture(); mutate(value); assert.equal(contentSchema.safeParse(value).success, false);
  }
});
test('rejects script URLs, external image hosts, and deceptive Cloudinary hostnames', () => {
  for (const value of ['javascript:alert(1)', 'https://example.com/x.jpg', 'https://res.cloudinary.com.evil.com/demo/image/upload/x.jpg', 'https://res.cloudinary.com@evil.com/demo/image/upload/x.jpg', '../secret']) assert.equal(imageSchema.safeParse(value).success, false);
  assert.equal(imageSchema.safeParse('robot-lab').success, true);
  assert.equal(imageSchema.safeParse('https://res.cloudinary.com/my-cloud/image/upload/v1/gatrix/photo.jpg').success, true);
  const data = fixture(); data.site.joinUrl = 'javascript:alert(1)'; assert.equal(contentSchema.safeParse(data).success, false);
});
test('admin checks require verified identity and allowlist membership or a literal claim', () => {
  for (const token of [null, {}, { uid: 'user' }, { uid: 'user', admin: 'true' }, { admin: true }, { uid: 'user', admin: false }]) assert.equal(authorizedAdmin(token, {}), false);
  assert.equal(authorizedAdmin({ uid: 'admin', admin: true }, {}), true);
  assert.equal(authorizedAdmin({ uid: 'owner' }, { ADMIN_UIDS: 'one, owner, two' }), true);
  assert.equal(authorizedAdmin({ uid: 'owner-other' }, { ADMIN_UIDS: 'owner' }), false);
});
test('revision validation rejects negative, fractional, and unsafe values', () => {
  for (const revision of [-1, 0.5, '1', undefined, NaN, Number.MAX_SAFE_INTEGER + 1]) assert.equal(validRevision(revision), false);
  assert.equal(validRevision(0), true); assert.equal(validRevision(12), true);
});
test('upload signature covers restrictive parameters without exposing the secret', () => {
  const secret = 'test-only-secret'; const result = uploadParameters('test-cloud', 'public-key', secret, 1700000000000);
  const { signature, api_key, cloud_name, ...signed } = result;
  const expected = createHash('sha1').update(Object.keys(signed).sort().map(key => `${key}=${signed[key]}`).join('&') + secret).digest('hex');
  assert.equal(signature, expected); assert.equal(result.overwrite, 'false'); assert.equal(result.upload_preset, 'gatrix_admin');
  assert.match(result.public_id, /^gatrix\/[\w-]+$/); assert.equal(result.timestamp, '1700000000'); assert.equal(JSON.stringify(result).includes(secret), false);
  assert.notEqual(uploadParameters('test-cloud', 'key', secret).public_id, result.public_id);
});
