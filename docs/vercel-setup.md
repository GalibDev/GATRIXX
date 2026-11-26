# Deploy GATRIX to Vercel

The website and `/admin/` are static Astro pages on Vercel. Authentication, database access, and callable backend functions remain on Firebase; photos use Cloudinary. No Astro Vercel adapter is necessary for this static deployment.

## First deployment

1. Open Vercel → Add New → Project and import `GalibDev/GATRIXX` from GitHub, branch `main`.
2. Keep Root Directory at the repository root. Framework is Astro. `vercel.json` already specifies install `npm ci`, build `npm run build`, and output `dist`.
3. Select Node.js **24.x** for the website build. The separate Firebase Cloud Functions runtime remains Node.js 22.
4. Under Environment Variables, add the values from your local ignored `.env` file for Production and Preview:

| Variable | Initial value |
| --- | --- |
| `PUBLIC_FIREBASE_API_KEY` | Firebase Web App API key from local `.env` |
| `PUBLIC_FIREBASE_AUTH_DOMAIN` | `gatrixx-21383.firebaseapp.com` |
| `PUBLIC_FIREBASE_PROJECT_ID` | `gatrixx-21383` |
| `PUBLIC_FIREBASE_APP_ID` | Firebase Web App ID from local `.env` |
| `PUBLIC_FIREBASE_FUNCTIONS_REGION` | `asia-south1` |
| `CONTENT_SOURCE` | `local` during setup |

Leave `PUBLIC_CLOUDINARY_CLOUD_NAME` unset until the reference image assets have been uploaded under matching public IDs. Newly uploaded full Cloudinary URLs still work without it.

5. Click Deploy. `/` should show the website and `/admin/` the login page. Login, saving, and uploads still require the Firebase backend setup below. A successful Vercel deployment does not deploy Firebase functions or grant admin access.
6. Add the exact production hostname (without protocol/path) to Firebase Authentication → Settings → Authorized domains. Add any custom domain too.

Never put Cloudinary API Secret or a Firebase service-account key in a `PUBLIC_` variable. The current backend expects its secrets in Firebase Secret Manager, not Vercel.

## Enable saving, uploading, and publishing

Complete [admin setup](admin-setup.md): enable email/password, grant the administrator claim, configure the signed Cloudinary `gatrix_admin` preset, set backend variables, and deploy Firestore rules and Cloud Functions.

In Vercel Project Settings → Git → Deploy Hooks, create a hook named `GATRIX CMS` targeting `main`. Save the secret hook URL into Firebase from the repository root:

```sh
npx firebase-tools functions:secrets:set DEPLOY_HOOK_URL --project gatrixx-21383
npx firebase-tools functions:secrets:set CLOUDINARY_API_SECRET --project gatrixx-21383
npx firebase-tools deploy --only firestore:rules,functions --project gatrixx-21383
```

These commands require Firebase CLI login and appropriate project permissions. Enter each secret only at the CLI prompt. Redeploy the functions after setting or changing their secrets.

Once the Firestore database and rules are ready, change `CONTENT_SOURCE` to `firebase` in Vercel's **Production** environment, then redeploy. Change Preview too if preview builds should use the published snapshot. Admin publishing will now save the public snapshot and call the hook to rebuild the static website.

Deploy Hooks may reuse the build cache. This application fetches published content afresh during each build, so the newest published document is rendered. The panel reports a build request; verify success in Vercel Deployments before expecting live changes.

If a build fails with Firestore `403`, check the database and deployed [rules](../firestore.rules). Do not make the draft or all database documents public. Only `content/published` is intended for anonymous document reads.

References: [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json), [Deploy Hooks](https://vercel.com/docs/deploy-hooks), [Astro deployment](https://docs.astro.build/en/guides/deploy/).
