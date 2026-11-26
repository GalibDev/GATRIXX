# GATRIX admin setup

Open `/admin/` on the website. Until Firebase is configured, the page shows setup guidance and an explicitly labelled editor preview. Preview changes exist only in memory; save, publish, and upload are disabled. JSON export works for complete, valid drafts.

## 1. Firebase project and account

1. Create a Firebase project and register a Web App.
2. Create the default Cloud Firestore database in production mode. Select an appropriate region near your users (Functions currently use `asia-south1`).
3. Enable Authentication → Email/Password. Add your website domain and localhost to authorized domains as needed.
4. Create the administrator's email/password account from the Firebase console. There is no public sign-up screen.
5. Copy `.env.example` to `.env` and fill in all four `PUBLIC_FIREBASE_*` Web App configuration fields. Use the same variables in your static host's build environment. These are public identifiers, not access controls.
6. Firebase Cloud Functions deployment requires a billing-enabled project. Check Firebase's current pricing before enabling it.

Install the official Firebase CLI if needed, log in, and select your project:

```sh
npm install -g firebase-tools
firebase login
firebase use --add
cd functions
npm ci
cd ..
```

Grant the admin custom claim from a trusted development machine using Application Default Credentials for this Firebase project. For example, use `gcloud auth application-default login`, set its quota project when prompted, and provide the project ID through `GOOGLE_CLOUD_PROJECT`. The identity needs Firebase Authentication admin permission. Alternatively use a securely stored service account via `GOOGLE_APPLICATION_CREDENTIALS`; never commit the key.

```sh
cd functions
npm run grant-admin -- FIREBASE_AUTH_USER_UID
cd ..
```

The script preserves existing custom claims and adds `admin: true`. Sign out and back in after granting/revoking claims. A signed-in user without this claim cannot read the draft, save content, publish, or request upload signatures.

## 2. Cloudinary uploads

1. Create a Cloudinary product environment.
2. Copy `functions/.env.example` to `functions/.env.<your-firebase-project-id>` and fill in `CLOUDINARY_CLOUD_NAME` and `CLOUDINARY_API_KEY`.
3. Create a **signed** upload preset named `gatrix_admin` in Cloudinary. Set a 10 MB maximum file size and restrict formats to JPEG, PNG, WebP, and AVIF. The server signs the preset name, format allowlist, unique public ID, timestamp, and `overwrite=false`. Do not enable unsigned uploads for this panel.
4. Set `PUBLIC_CLOUDINARY_CLOUD_NAME` in the website build environment **only after uploading the existing local images** under matching `gatrix/<name>` public IDs. Otherwise leave it blank: newly uploaded image URLs still use Cloudinary, while reference images continue using their local WebP fallbacks.
5. Set the API secret through Secret Manager:

```sh
firebase functions:secrets:set CLOUDINARY_API_SECRET
```

The secret is used only by the Cloud Function and never shipped to browsers. Upload signatures require an admin claim and have a per-admin limit of 60 requests per hour. Images go directly from the browser to Cloudinary. Removing a content item does not delete the underlying Cloudinary asset, so shared images remain safe; clean up unused assets from the Cloudinary dashboard.

## 3. Connect publishing to your host

Create an HTTPS **deploy/build hook** on the static host connected to this repository (for example, Netlify or Vercel). Configure the host to run `npm ci && npm run build`, serve `dist`, and provide the same Firebase Web App environment variables. Set its secret hook URL:

```sh
firebase functions:secrets:set DEPLOY_HOOK_URL
firebase deploy --only firestore:rules,functions
npm run build
```

After creating the database and deploying the rules, set `CONTENT_SOURCE=firebase` in `.env` and your host's build environment. During initial setup `CONTENT_SOURCE=local` keeps the homepage using reference content while Firebase login configuration is added; saved/published CMS changes will not appear on the homepage until this switch is made.

Deploy `dist/` using your chosen host. `firebase.json` also includes optional Firebase Hosting configuration, but Firebase Hosting alone does not supply an automatic build hook: wire a secured CI trigger if using that host. Do not point `DEPLOY_HOOK_URL` at a normal website page.

**Save draft** validates and stores a private `content/draft` document. Revision checks prevent one admin silently overwriting another admin's draft. **Publish changes** requires a saved draft, confirmation, and a deployment hook. The function validates the draft again, copies it to `content/published`, and requests the host build. The homepage reads only that published snapshot at build time. Visitors do not load the Firebase SDK or wait for Firestore.

The UI reports “build requested”, not “deployment succeeded”. Check your host's deployment status for completion. A failed hook keeps the published snapshot and reports the failure; publish again to retry. Builds fail on Firestore permission/network errors rather than silently deploying outdated defaults. A missing initial published document uses the reference content until the first publish.

## 4. Verify before going live

- Sign in as the approved admin and save a draft.
- Try a normal non-admin user: access must be denied.
- Upload an image, save, reload, and verify the selected image persists.
- Open two admin sessions and save competing drafts: the second stale save must be rejected.
- Publish and check the host's build logs, then the public homepage.
- Confirm Firestore rules are deployed: only `content/published` allows anonymous document reads; all client writes are denied. Writes happen exclusively through validating admin-only callable functions.

Local verification commands:

```sh
npm test
npm run build
npm audit
npm --prefix functions run check
```

The unit tests cover content validation, date and image restrictions, administrator checks, and signed upload parameter integrity. Live Auth, Firestore Rules, Cloudinary, and deployment-hook verification require your configured accounts; unit tests do not replace those checks.

Official references: [Firebase callable functions](https://firebase.google.com/docs/functions/callable), [Firestore rules](https://firebase.google.com/docs/firestore/security/get-started), [Cloudinary upload signatures](https://cloudinary.com/documentation/authentication_signatures).
