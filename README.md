# GATRIX

Static Astro + TypeScript + Tailwind website, based on the supplied design. No React runtime, remote fonts, or slider dependencies.

## Develop and build

```sh
npm ci
npm run dev
npm run build
npm run preview
```

Deploy `dist/` to any static host. Build runs Astro's TypeScript diagnostics first.

For Vercel, import this GitHub repository and follow [Vercel setup](docs/vercel-setup.md). Build settings and admin response headers are included in `vercel.json`.

## Update content

Open `/admin/` to manage projects, members, events, hero memories, statistics, site text, and contact settings. The panel uses Firebase email/password login and a Vercel `/api/admin` backend with a server-side UID allowlist, private drafts, Cloudinary uploads, ordering, removal, JSON export, and publishing through a build hook. Without configuration it offers an explicitly labelled in-memory editor preview.

See [Vercel setup](docs/vercel-setup.md) for Firebase service-account credentials, approved UID, Cloudinary secrets, and deploy hook variables. No Firebase Functions or Secret Manager is used. Public project configuration is prepared locally; live persistence and uploads require server secrets in your Vercel dashboard.

`src/data/site.ts` supplies initial reference content. When Firebase is configured, the public homepage reads the published Firestore snapshot **at build time**, keeping the Firebase SDK off the public page. Saved drafts remain private. Styling and responsive breakpoints are in `src/styles/global.css`.

The names, statistics, dates, and photos are reference content from the provided screenshot, not independently verified. Replace or confirm them before public launch. No official contact address, recruitment URL, video, or newsletter service was supplied; the site clearly describes pending contact details rather than accepting submissions without a backend.

## Images and Cloudinary

Local WebP assets are cropped from the user-provided screenshot for visual fidelity. They are deliberately small and will need original high-resolution team photographs for a full-quality launch. `scripts/prepare-reference-images.mjs` reproduces the crops from the original 1024 × 1536 reference; it is not run during deployment.

For Cloudinary delivery, upload originals to `gatrix/<asset-name>` in your own cloud, preserving the names in `public/images/`. Copy `.env.example` to `.env` and set `PUBLIC_CLOUDINARY_CLOUD_NAME`, then rebuild. `src/lib/images.ts` automatically enables responsive Cloudinary transformations (`f_auto,q_auto,c_limit`) and srcsets. Without configuration the site works entirely from local assets. No account credentials are required in client code.

The hero supports autoplay, previous/next, pagination, touch swipe, pause/play, hover/focus pause, document visibility pause, and reduced-motion preferences. Navigation, dialogs, and theme switching use small native scripts. Below-the-fold images are lazy loaded; the first hero image has high fetch priority.
