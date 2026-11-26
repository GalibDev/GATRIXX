import { site, slides, stats, projects, members, events } from '../data/site';
import { contentSchema } from '../../functions/shared/content.mjs';
import type { z } from 'zod';
export type SiteContent = z.infer<typeof contentSchema>;
export const defaultContent: SiteContent = contentSchema.parse({ site, slides, stats, projects, members, events });
