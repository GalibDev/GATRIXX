import { createHash, randomUUID } from 'node:crypto';

export function isAdmin(auth) { return !!auth?.uid && auth.token?.admin === true; }
export function validRevision(value) { return Number.isSafeInteger(value) && value >= 0; }
export function uploadParameters(cloudName, apiKey, secret, now = Date.now()) {
  const timestamp = Math.floor(now / 1000);
  const public_id = `gatrix/${randomUUID()}`;
  // Sign restrictive upload parameters, not anything supplied by the browser.
  const params = { allowed_formats: 'jpg,jpeg,png,webp,avif', overwrite: 'false', public_id, timestamp: String(timestamp), upload_preset: 'gatrix_admin' };
  const stringToSign = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&');
  return { ...params, cloud_name: cloudName, api_key: apiKey, signature: createHash('sha1').update(stringToSign + secret).digest('hex') };
}
