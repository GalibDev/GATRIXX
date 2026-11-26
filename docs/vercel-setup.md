# GATRIX on Vercel

Website: https://gatrixx.vercel.app/ · Admin: https://gatrixx.vercel.app/admin/

The Astro website and admin UI are static. `/api/admin` is a Vercel Node.js Function. Firebase provides Authentication and Firestore only. No Firebase Functions or Firebase Secret Manager deployment is needed for this implementation.

## Environment variables

In Vercel → Project → Settings → Environment Variables, configure these for **Production**. Redeploy after changes. Only enable secrets for trusted Preview deployments when needed.

| Name | Value |
| --- | --- |
| `PUBLIC_FIREBASE_API_KEY` | Your Firebase Web App API key |
| `PUBLIC_FIREBASE_AUTH_DOMAIN` | `gatrixx-21383.firebaseapp.com` |
| `PUBLIC_FIREBASE_PROJECT_ID` | `gatrixx-21383` |
| `PUBLIC_FIREBASE_APP_ID` | Your Firebase Web App ID |
| `CONTENT_SOURCE` | `local` initially; `firebase` after Firestore rules are ready |
| `ADMIN_UIDS` | `U29H6wZHfiTlcwsWRCJhMuf44mb2` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Entire service-account JSON, entered as a Sensitive variable |
| `CLOUDINARY_CLOUD_NAME` | `plbtpihz` |
| `CLOUDINARY_API_KEY` | `264721511813492` |
| `CLOUDINARY_API_SECRET` | Your Cloudinary API Secret, Sensitive |
| `DEPLOY_HOOK_URL` | Your Vercel Deploy Hook URL for branch `main`, Sensitive |

Do not prefix server-only variables with `PUBLIC_`. Do not put private credentials into Git, screenshots, chat, or frontend code. Leave `PUBLIC_CLOUDINARY_CLOUD_NAME` unset until local reference images are uploaded with matching `gatrix/<name>` IDs; new Cloudinary URLs already work independently.

### Firebase service-account credential

1. Open Firebase Console → project `gatrixx-21383` → Project settings → Service accounts.
2. Choose Firebase Admin SDK → Generate new private key, then download the JSON securely.
3. In Vercel, create `FIREBASE_SERVICE_ACCOUNT_JSON` and paste the **whole JSON document** as its value. Use Sensitive visibility. The backend verifies the JSON belongs to your configured project.
4. Keep the downloaded file outside the repository and do not share it in chat. Use a service account authorized for Firestore reads/writes and Firebase Auth token/user verification. Rotate the key if it is exposed.

`ADMIN_UIDS` is checked only after Firebase verifies the signed ID token and checks revocation. A UID supplied in a request body grants no access. The configured owner UID can use the panel without generating custom admin claims.

### Firebase Authentication and database

Enable Email/Password in Firebase Auth and create the account matching the approved UID. Add `gatrixx.vercel.app` and any custom domain to Auth → Settings → Authorized domains.

The admin screen also supports **Continue with Google**. Enable Google in Firebase Auth → Sign-in method and choose the project's support email. Google sign-in still requires an approved Firebase UID: if it creates a different account, add that account's verified UID to the server-only `ADMIN_UIDS` list and redeploy. Do not approve accounts by a browser-supplied email address. Popup cancellation, blocked popups, unauthorized domains, and disabled providers show actionable messages.

Create the default Firestore database, then paste [firestore.rules](../firestore.rules) into Firebase Console → Firestore → Rules and Publish. Alternatively:

```sh
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project gatrixx-21383
```

No client may read drafts or write documents directly. The server Admin SDK performs these operations after validating authentication, permissions, and content. Only `content/published` allows anonymous document reads for the static website build.

### Cloudinary

Create a **signed** upload preset named `gatrix_admin`. Restrict it to JPEG, PNG, WebP and AVIF with a maximum file size of 10 MB. Leave unsigned uploads disabled. The API signs the preset, allowed formats, a unique image ID, timestamp, and `overwrite=false`. Upload signing is limited to 60 requests per approved admin per hour. Images upload directly to Cloudinary; deleting a content record does not delete a potentially shared asset.

### Publish hook

In Vercel Project Settings → Git → Deploy Hooks, create `GATRIX CMS` for `main`. Copy the resulting URL into `DEPLOY_HOOK_URL` as a Sensitive variable. Treat it as a secret; do not post it in chat. The API accepts only Vercel deploy-hook destinations and does not follow redirects.

Deploy the latest GitHub commit after setting variables. Once Firestore rules are ready, set `CONTENT_SOURCE=firebase` and redeploy. The homepage then reads the published snapshot at **build time**. Save keeps the draft private; Publish stores a validated snapshot and requests a fresh Vercel build. Check Vercel Deployments for actual completion. If the hook fails, the snapshot remains saved and publishing again retries the request.

## Local checks

```sh
npm ci
npm test
npm run build
npm audit
```

`npm run dev` previews Astro pages only. To exercise `/api/admin` locally with configured credentials, use `npm run dev:vercel` and the URL printed by Vercel CLI. Do not expect the API on Astro's standalone dev server.

Build settings are already in `vercel.json`: Astro, `npm ci`, `npm run build`, output `dist`, and no-store/noindex headers for admin pages. Select Node.js 24.x in Vercel. No Astro adapter is required for these static pages and the standalone API function.

Reference: [Vercel Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js), [environment variables](https://vercel.com/docs/environment-variables), [Deploy Hooks](https://vercel.com/docs/deploy-hooks), [Firebase Admin SDK](https://firebase.google.com/docs/admin/setup), [token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens).
