# GATRIX admin setup

The backend now runs on **Vercel Functions**, not Firebase Cloud Functions. Follow [Vercel setup](vercel-setup.md) for the exact variables and account configuration. Firebase Secret Manager and Blaze upgrade are not required for this backend; Firebase Auth/Firestore and Vercel remain subject to their own quotas and account limits.

The panel at `/admin/` supports:

- Email/password login through Firebase Auth.
- Server-side administrator UID allowlist (or an existing verified `admin: true` claim).
- Project, team, event, slider, statistics, and site-settings editing.
- Add, remove, reorder, and JSON export.
- Notice board: add/edit/remove announcements with title, date, multiline details, optional HTTPS link, and visible/hidden status. Reorder notices to choose their display order. Hidden notices remain in the private draft and are excluded from the published snapshot on the next publish.
- Cloudinary signed image upload.
- Private draft saving with revision conflict detection.
- Publish confirmation and Vercel deploy hook.

With no public Firebase config, it offers a clearly labelled in-memory editor preview. Saving, publishing, and uploads are disabled in preview. After configuration, the API needs a Firebase service-account credential plus `ADMIN_UIDS` to enable authenticated editing.

## Access and content flow

The browser signs in with Firebase, obtains a signed ID token, and sends it to `/api/admin`. The Vercel function checks token validity/revocation and administrator authorization on **every request**. It validates content and revisions before reading/writing Firestore. An authenticated non-admin cannot access drafts or upload signatures. All responses disable caching and omit server credentials and SDK internals.

Only the published snapshot is public. The homepage uses it during static generation, so visitors never download the Firebase SDK. During setup `CONTENT_SOURCE=local` keeps the initial reference content; switch to `firebase` only after creating the database and publishing the included rules.

## Final verification

1. Redeploy to Vercel after setting environment variables.
2. Sign in as the approved owner and save a draft.
3. Sign in as a different user: access must be denied.
4. Upload a supported image, save, reload, and verify persistence.
5. Use two sessions to save competing drafts: a stale save must be rejected.
6. Publish, check Vercel's deployment status, and inspect the updated homepage.

Run `npm test`, `npm run build`, and `npm audit` locally. Unit tests cover authorization boundaries, invalid tokens, input restrictions, stale saves, upload signatures/rate limits, and publish failures using injected test services. They do not replace live credential, Firestore rules, Cloudinary, and deployment checks.
