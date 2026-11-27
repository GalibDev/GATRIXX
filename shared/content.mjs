import { z } from 'zod';

const short = z.string().trim().min(1).max(140);
const paragraph = z.string().trim().min(1).max(4000);
const httpsUrl = z.string().url().max(2000).refine(value => new URL(value).protocol === 'https:', 'Use an HTTPS URL.');
// Only safe local asset names or Cloudinary image delivery URLs are accepted.
export const imageSchema = z.string().max(2000).refine(value => {
  if (/^[a-zA-Z0-9_-]+$/.test(value)) return true;
  try { const url = new URL(value); return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com' && /^\/[\w-]+\/image\/upload\//.test(url.pathname) && !url.username && !url.password; } catch { return false; }
}, 'Choose a local image name or upload a Cloudinary image.');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => { const date = new Date(`${value}T00:00:00Z`); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value; }, 'Use a valid calendar date.');

export const contentSchema = z.object({
  site: z.object({
    name: short, tagline: short, description: paragraph, github: httpsUrl,
    contactEmail: z.union([z.literal(''), z.string().email().max(254)]),
    joinUrl: z.union([z.literal(''), httpsUrl]),
    heroDescription: paragraph, aboutTitle: short, aboutDescription: paragraph, aboutImage: imageSchema,
    storyTitle: short, storyBody: paragraph,
    moreMembers: z.string().regex(/^\+?\d{1,3}$/),
  }).strict(),
  slides: z.array(z.object({ title: short, image: imageSchema, alt: short }).strict()).min(1).max(8),
  projects: z.array(z.object({ title: short, category: short, image: imageSchema, description: paragraph, detail: paragraph }).strict()).max(24),
  members: z.array(z.object({ name: short, role: short, image: imageSchema }).strict()).max(60),
  events: z.array(z.object({ title: short, date: short, iso: isoDate, image: imageSchema, description: paragraph, detail: paragraph }).strict()).max(24),
  notices: z.array(z.object({
    title: short, date: short, iso: isoDate, body: paragraph,
    visibility: z.enum(['visible', 'hidden']),
    link: z.union([z.literal(''), httpsUrl]),
    linkLabel: short,
  }).strict()).max(30).default([]),
  stats: z.array(z.object({ icon: z.enum(['trophy', 'box', 'calendar', 'star', 'users', 'rocket']), value: short, label: short }).strict()).length(4),
}).strict();

export function parseContent(value) { return contentSchema.parse(value); }
