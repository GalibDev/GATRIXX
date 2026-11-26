import { defaultContent, type SiteContent } from './content';
import { contentSchema } from '../../functions/shared/content.mjs';

type FirestoreValue = { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean; nullValue?: null; arrayValue?: { values?: FirestoreValue[] }; mapValue?: { fields?: Record<string, FirestoreValue> } };
export function decodeFirestore(value: FirestoreValue): unknown {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if (value.arrayValue) return (value.arrayValue.values ?? []).map(decodeFirestore);
  if (value.mapValue) return Object.fromEntries(Object.entries(value.mapValue.fields ?? {}).map(([key, child]) => [key, decodeFirestore(child)]));
  return null;
}

// Build-time only. Firebase SDK is never shipped on the public homepage.
export async function loadPublishedContent(): Promise<SiteContent> {
  if (import.meta.env.CONTENT_SOURCE === 'local') return defaultContent;
  const project = import.meta.env.PUBLIC_FIREBASE_PROJECT_ID;
  if (!project) return defaultContent;
  const response = await fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project)}/databases/(default)/documents/content/published`, { signal: AbortSignal.timeout(15000) });
  if (response.status === 404) return defaultContent;
  if (!response.ok) throw new Error(`Published content could not be loaded (${response.status}). Check Firestore rules and project configuration.`);
  const document = await response.json();
  return contentSchema.parse(decodeFirestore(document.fields?.content ?? {}));
}
